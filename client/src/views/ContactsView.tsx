import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { ContactForm } from '../components/ContactForm'
import { CropIcon } from '../components/CropIcon'
import { DueLabel } from '../components/DueLabel'
import { FilterMenu, type FilterOption } from '../components/FilterMenu'
import { Modal } from '../components/Modal'
import { Panel } from '../components/Panel'
import { PixelGlyph } from '../components/PixelGlyph'
import { addDays, daysUntil, formatDay, todayISO } from '../format'
import {
  CONTACT_CHANNELS,
  CONTACT_RELATIONSHIPS,
  CONTACT_STATUSES,
  type Application,
  type Contact,
  type ContactInput,
  type ContactStatus,
} from '../types'

const FOLLOW_UP_DAYS = 7
const INTERACTIONS = new Set<ContactStatus>(['reached_out', 'replied', 'talked'])
const STATUS_BY_KEY = Object.fromEntries(CONTACT_STATUSES.map((s) => [s.key, s])) as Record<ContactStatus, (typeof CONTACT_STATUSES)[number]>
const STATUS_OPTIONS: FilterOption<ContactStatus>[] = CONTACT_STATUSES
const STATUS_SHORTCUTS = [
  { label: 'Active', keys: CONTACT_STATUSES.filter((s) => s.open).map((s) => s.key) },
  { label: 'Closed', keys: CONTACT_STATUSES.filter((s) => !s.open).map((s) => s.key) },
]

const labelOf = <K extends string>(list: { key: K; label: string }[], key: K | null) => list.find((x) => x.key === key)?.label

// A status change also records the contact date, and reaching out sets a follow-up a week later.
function statusChange(c: Contact, status: ContactStatus): ContactInput {
  const today = todayISO()
  const patch: ContactInput = { status }
  if (INTERACTIONS.has(status)) patch.last_contacted_on = today
  if (status === 'reached_out' && !c.follow_up_on) patch.follow_up_on = addDays(today, FOLLOW_UP_DAYS)
  if (!STATUS_BY_KEY[status].open) patch.follow_up_on = null
  return patch
}

// Emails open the mail app; anything else is treated as a URL.
function contactHref(link: string): string {
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(link)) return `mailto:${link}`
  return /^https?:\/\//i.test(link) ? link : `https://${link}`
}

// How far along a status is, for summarizing a company by its most advanced contact.
const PROGRESS: Record<ContactStatus, number> = { no_response: 0, to_contact: 1, reached_out: 2, replied: 3, talked: 4, referred: 5 }

const NO_COMPANY = 'No company'

// "Senior SWE · Alumni", without repeating when the role and relationship say the same thing.
function subtitle(c: Contact): string {
  const relationship = labelOf(CONTACT_RELATIONSHIPS, c.relationship)
  const parts = [c.role?.trim(), relationship].filter((x): x is string => !!x)
  return parts.filter((x, i) => parts.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).join(' · ')
}
const companyKey = (c: Contact) => c.company?.trim().toLowerCase() || ''

interface CompanyGroup {
  key: string
  name: string
  people: Contact[]
  furthest: ContactStatus
  nextFollowUp: string | null
  applicationId: number | null
}

// The same company may be typed differently ("spotify ", "Spotify"); show the most common
// spelling, preferring one with capitals.
function displayName(people: Contact[]): string {
  const counts = new Map<string, number>()
  for (const p of people) {
    const name = p.company!.trim()
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  const score = (name: string) => counts.get(name)! * 2 + (/[A-Z]/.test(name) ? 1 : 0)
  return [...counts.keys()].sort((a, b) => score(b) - score(a))[0]
}

const isDue = (c: Contact) => STATUS_BY_KEY[c.status].open && !!c.follow_up_on && daysUntil(c.follow_up_on) <= 0

export function ContactsView() {
  const [contacts, setContacts] = useState<Contact[]>([])
  const [apps, setApps] = useState<Application[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statuses, setStatuses] = useState<ContactStatus[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [adding, setAdding] = useState<{ company: string } | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  useEffect(() => {
    Promise.all([api.listContacts(), api.listApplications()])
      .then(
        ([c, a]) => {
          setContacts(c)
          setApps(a)
        },
        (e: Error) => setError(e.message),
      )
      .finally(() => setLoading(false))
  }, [])

  const appById = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps])
  const replace = (updated: Contact) => setContacts((list) => list.map((c) => (c.id === updated.id ? updated : c)))

  async function update(c: Contact, patch: ContactInput) {
    try {
      replace(await api.updateContact(c.id, patch))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const filtering = search.trim() !== '' || statuses.length > 0

  // Matching people grouped by company, A to Z, with "No company" last.
  const groups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const byCompany = new Map<string, Contact[]>()
    for (const c of contacts) {
      if (statuses.length && !statuses.includes(c.status)) continue
      if (q && ![c.name, c.company, c.role].some((f) => f?.toLowerCase().includes(q))) continue
      byCompany.set(companyKey(c), [...(byCompany.get(companyKey(c)) ?? []), c])
    }
    const out: CompanyGroup[] = [...byCompany.entries()].map(([key, people]) => {
      people.sort((a, b) => a.name.localeCompare(b.name))
      const followUps = people.filter((p) => p.follow_up_on && STATUS_BY_KEY[p.status].open).map((p) => p.follow_up_on!).sort()
      return {
        key,
        name: key ? displayName(contacts.filter((c) => companyKey(c) === key)) : NO_COMPANY,
        people,
        furthest: people.reduce((best, p) => (PROGRESS[p.status] > PROGRESS[best] ? p.status : best), people[0].status),
        nextFollowUp: followUps[0] ?? null,
        applicationId: people.find((p) => p.application_id)?.application_id ?? null,
      }
    })
    return out.sort((a, b) => (!a.key ? 1 : !b.key ? -1 : a.name.localeCompare(b.name)))
  }, [contacts, search, statuses])

  // Tidy company name per company key, from everyone at that company (not just filter matches).
  const companyNames = useMemo(() => {
    const byKey = new Map<string, Contact[]>()
    for (const c of contacts) if (companyKey(c)) byKey.set(companyKey(c), [...(byKey.get(companyKey(c)) ?? []), c])
    return new Map([...byKey.entries()].map(([k, people]) => [k, displayName(people)]))
  }, [contacts])

  // Searching or filtering opens every matching company so the matches are visible.
  const isOpen = (key: string) => filtering || expanded.has(key)
  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  const companyCount = new Set(contacts.map(companyKey)).size

  const due = contacts.filter(isDue).sort((a, b) => (a.follow_up_on ?? '').localeCompare(b.follow_up_on ?? ''))
  const waiting = contacts.filter((c) => c.status === 'reached_out').length
  const selected = contacts.find((c) => c.id === selectedId)

  if (loading) return <Panel title="Neighbors"><p className="muted">Loading…</p></Panel>

  return (
    <>
      <Panel
        title="Neighbors"
        actions={
          <button className="btn btn--primary" onClick={() => setAdding({ company: '' })}>
            + Add person
          </button>
        }
      >
        {error && <p className="error">{error}</p>}

        {contacts.length === 0 ? (
          <div className="empty">
            <CropIcon stage="wishlist" size={96} />
            <p className="empty__title">No neighbors yet</p>
            <p>Add the people you've reached out to (recruiters, alumni, referrals) to keep track of follow-ups.</p>
          </div>
        ) : (
          <>
            <p className="field-summary">
              <strong>{contacts.length}</strong> {contacts.length === 1 ? 'person' : 'people'} at <strong>{companyCount}</strong>{' '}
              {companyCount === 1 ? 'company' : 'companies'} · <strong>{waiting}</strong> waiting on a reply ·{' '}
              <strong>{due.length}</strong> follow-up{due.length === 1 ? '' : 's'} due
            </p>

            {due.length > 0 && (
              <section className="practice-due">
                <h3>Follow up</h3>
                <ul className="due-list">
                  {due.map((c) => (
                    <li key={c.id}>
                      <div className="due-list__main">
                        <button className="link-button" onClick={() => setSelectedId(c.id)}>
                          {c.name}
                          {companyKey(c) && <span className="muted"> · {companyNames.get(companyKey(c))}</span>}
                        </button>
                        <span className="muted">
                          {STATUS_BY_KEY[c.status].label}
                          {c.last_contacted_on && ` · last contact ${formatDay(c.last_contacted_on)}`} · due <DueLabel day={c.follow_up_on} />
                        </span>
                      </div>
                      <button
                        className="btn btn--small"
                        title={`Logs today as the last contact and reminds you again in ${FOLLOW_UP_DAYS} days`}
                        onClick={() => update(c, { last_contacted_on: todayISO(), follow_up_on: addDays(todayISO(), FOLLOW_UP_DAYS) })}
                      >
                        Followed up
                      </button>
                      <button className="btn btn--small" onClick={() => update(c, { follow_up_on: null })}>
                        Clear
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="toolbar contacts-toolbar">
              <input
                type="search"
                className="input toolbar__search"
                placeholder="Search name, company, role…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search people"
              />
              <FilterMenu label="Status" options={STATUS_OPTIONS} selected={statuses} onChange={setStatuses} shortcuts={STATUS_SHORTCUTS} showLabel align="right" />
              {!filtering && groups.length > 1 && (
                <button
                  className="btn btn--small"
                  onClick={() => setExpanded(expanded.size >= groups.length ? new Set() : new Set(groups.map((g) => g.key)))}
                >
                  {expanded.size >= groups.length ? 'Collapse all' : 'Expand all'}
                </button>
              )}
            </div>

            {groups.length === 0 ? (
              <p className="muted empty">Nobody matches those filters.</p>
            ) : (
              <table className="crops contacts-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Status</th>
                    <th>Last contact</th>
                    <th>Follow up</th>
                    <th>Application</th>
                    <th>
                      <span className="sr-only">Link</span>
                    </th>
                  </tr>
                </thead>
                {groups.map((g) => {
                  const open = isOpen(g.key)
                  const groupApp = g.applicationId ? appById.get(g.applicationId) : undefined
                  return (
                    <tbody key={g.key || '_none'} className={`company-group ${open ? 'company-group--open' : ''}`}>
                      <tr className="company-row" onClick={() => !filtering && toggle(g.key)}>
                        <td colSpan={6}>
                          <div className="company-row__inner">
                            <button
                              className="company-row__toggle"
                              aria-expanded={open}
                              aria-label={`${open ? 'Collapse' : 'Expand'} ${g.name}`}
                              disabled={filtering}
                              onClick={(e) => {
                                e.stopPropagation()
                                toggle(g.key)
                              }}
                            >
                              <PixelGlyph glyph={open ? 'arrowDown' : 'arrowRight'} />
                            </button>
                            <span className="company-row__name">{g.name}</span>
                            <span className="company-row__count">
                              {g.people.length} {g.people.length === 1 ? 'person' : 'people'}
                            </span>
                            <span className={`chip chip--contact-${g.furthest}`}>{STATUS_BY_KEY[g.furthest].label}</span>
                            {g.nextFollowUp && (
                              <span className="company-row__meta">
                                Follow up <DueLabel day={g.nextFollowUp} />
                              </span>
                            )}
                            {groupApp && <span className="company-row__meta">Applied: {groupApp.position}</span>}
                            <button
                              className="btn btn--small company-row__add"
                              onClick={(e) => {
                                e.stopPropagation()
                                setAdding({ company: g.key ? g.name : '' })
                              }}
                            >
                              + Add person
                            </button>
                          </div>
                        </td>
                      </tr>
                      {open &&
                        g.people.map((c) => {
                          const app = c.application_id ? appById.get(c.application_id) : undefined
                          return (
                            <tr key={c.id} className="person-row" onClick={() => setSelectedId(c.id)}>
                              <td className="crops__company">
                                <button className="link-button" onClick={() => setSelectedId(c.id)}>
                                  {c.name}
                                </button>
                                {subtitle(c) && <span className="contact-sub">{subtitle(c)}</span>}
                              </td>
                              <td className="crops__status">
                                <ContactStatusSelect value={c.status} onChange={(s) => update(c, statusChange(c, s))} />
                              </td>
                              <td data-label="Last contact">{c.last_contacted_on ? formatDay(c.last_contacted_on) : <span className="muted">—</span>}</td>
                              <td data-label="Follow up">
                                {c.follow_up_on && STATUS_BY_KEY[c.status].open ? <DueLabel day={c.follow_up_on} /> : <span className="muted">—</span>}
                              </td>
                              <td data-label="Application">{app ? app.position : <span className="muted">—</span>}</td>
                              <td className="crops__link">
                                {c.link && (
                                  <a href={contactHref(c.link)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                                    {labelOf(CONTACT_CHANNELS, c.channel) ?? 'Profile'} ↗
                                  </a>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                    </tbody>
                  )
                })}
              </table>
            )}
          </>
        )}
      </Panel>

      {adding && (
        <Modal title={adding.company ? `Add someone at ${adding.company}` : 'Add a neighbor'} onClose={() => setAdding(null)}>
          <ContactForm
            initial={{ status: 'to_contact', company: adding.company || null }}
            applications={apps}
            submitLabel="Add person"
            onSubmit={async (values) => {
              // New contacts marked as reached out get the usual follow-up.
              if (values.status && INTERACTIONS.has(values.status) && !values.last_contacted_on) values.last_contacted_on = todayISO()
              if (values.status === 'reached_out' && !values.follow_up_on) values.follow_up_on = addDays(todayISO(), FOLLOW_UP_DAYS)
              const created = await api.createContact(values)
              setContacts((list) => [created, ...list])
              setExpanded((prev) => new Set(prev).add(companyKey(created)))
              setAdding(null)
            }}
          />
        </Modal>
      )}

      {selected && (
        <Modal title={selected.name} onClose={() => setSelectedId(null)}>
          <ContactForm
            key={selected.id}
            initial={selected}
            applications={apps}
            submitLabel="Save changes"
            onSubmit={async (values) => {
              replace(await api.updateContact(selected.id, values))
              setSelectedId(null)
            }}
            extraActions={
              <button
                type="button"
                className="btn btn--danger"
                onClick={async () => {
                  if (!confirm(`Delete ${selected.name}?`)) return
                  try {
                    await api.deleteContact(selected.id)
                    setContacts((list) => list.filter((c) => c.id !== selected.id))
                    setSelectedId(null)
                  } catch (e) {
                    setError((e as Error).message)
                  }
                }}
              >
                Delete
              </button>
            }
          />
        </Modal>
      )}
    </>
  )
}

function ContactStatusSelect({ value, onChange }: { value: ContactStatus; onChange: (s: ContactStatus) => void }) {
  return (
    <label className={`chip chip--contact-${value} status-select`} onClick={(e) => e.stopPropagation()}>
      <select value={value} aria-label="Status" onChange={(e) => onChange(e.target.value as ContactStatus)}>
        {CONTACT_STATUSES.map((s) => (
          <option key={s.key} value={s.key}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  )
}
