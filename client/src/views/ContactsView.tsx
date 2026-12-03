import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { ContactForm } from '../components/ContactForm'
import { CompanyLogo } from '../components/CompanyLogo'
import { CropIcon } from '../components/CropIcon'
import { Modal } from '../components/Modal'
import { Panel } from '../components/Panel'
import { PixelGlyph } from '../components/PixelGlyph'
import { formatDay } from '../format'
import type { Contact } from '../types'

const companyKey = (c: Contact) => c.company?.trim().toLowerCase() || ''

// People saved before company was required may have none.
const NO_COMPANY = 'No company'

interface CompanyGroup {
  key: string
  name: string
  people: Contact[]
  lastContact: string | null
}

// The same company may be typed differently ("spotify ", "Spotify"); show the most common
// spelling, preferring one with capitals.
function displayName(people: Contact[]): string {
  const counts = new Map<string, number>()
  for (const p of people) {
    const name = (p.company ?? '').trim()
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  const score = (name: string) => counts.get(name)! * 2 + (/[A-Z]/.test(name) ? 1 : 0)
  return [...counts.keys()].sort((a, b) => score(b) - score(a))[0]
}

// Emails open the mail app; anything else is treated as a URL.
function contactLink(link: string): { href: string; label: string } {
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(link)) return { href: `mailto:${link}`, label: 'Email' }
  const href = /^https?:\/\//i.test(link) ? link : `https://${link}`
  return { href, label: /linkedin\.com/i.test(link) ? 'LinkedIn' : 'Profile' }
}

export function ContactsView() {
  const [contacts, setContacts] = useState<Contact[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [adding, setAdding] = useState<{ company: string } | null>(null)
  // Companies are open unless collapsed.
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  useEffect(() => {
    api
      .listContacts()
      .then(setContacts, (e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const replace = (updated: Contact) => setContacts((list) => list.map((c) => (c.id === updated.id ? updated : c)))
  const searching = search.trim() !== ''

  // Matching people grouped by company, A to Z.
  const groups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const all = new Map<string, Contact[]>()
    for (const c of contacts) all.set(companyKey(c), [...(all.get(companyKey(c)) ?? []), c])
    const out: CompanyGroup[] = []
    for (const [key, everyone] of all) {
      const people = everyone
        .filter((c) => !q || [c.name, c.company, c.role, c.notes].some((f) => f?.toLowerCase().includes(q)))
        .sort((a, b) => a.name.localeCompare(b.name))
      if (people.length === 0) continue
      const dates = everyone.map((c) => c.last_contacted_on).filter((d): d is string => !!d).sort()
      out.push({ key, name: key ? displayName(everyone) : NO_COMPANY, people, lastContact: dates.at(-1) ?? null })
    }
    return out.sort((a, b) => (!a.key ? 1 : !b.key ? -1 : a.name.localeCompare(b.name)))
  }, [contacts, search])

  // Searching opens every matching company so the matches are visible.
  const isOpen = (key: string) => searching || !collapsed.has(key)
  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  const companyCount = new Set(contacts.map(companyKey)).size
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
            <p>Add the people you've reached out to, grouped by company.</p>
          </div>
        ) : (
          <>
            <p className="field-summary">
              <strong>{contacts.length}</strong> {contacts.length === 1 ? 'person' : 'people'} at <strong>{companyCount}</strong>{' '}
              {companyCount === 1 ? 'company' : 'companies'}
            </p>

            <div className="toolbar">
              <input
                type="search"
                className="input toolbar__search"
                placeholder="Search name, company, role, notes…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search people"
              />
              {!searching && groups.length > 1 && (
                <button
                  className="btn btn--small"
                  onClick={() => setCollapsed(collapsed.size > 0 ? new Set() : new Set(groups.map((g) => g.key)))}
                >
                  {collapsed.size > 0 ? 'Expand all' : 'Collapse all'}
                </button>
              )}
            </div>

            {groups.length === 0 ? (
              <p className="muted empty">Nobody matches that search.</p>
            ) : (
              <table className="crops contacts-table">
                {/* Fixed widths, so columns don't shift when companies collapse or expand */}
                <colgroup>
                  <col />
                  <col className="contacts-table__last" />
                  <col className="contacts-table__link" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Last contact</th>
                    <th>
                      <span className="sr-only">Link</span>
                    </th>
                  </tr>
                </thead>
                {groups.map((g) => {
                  const open = isOpen(g.key)
                  return (
                    <tbody key={g.key || '_none'} className={`company-group ${open ? 'company-group--open' : ''}`}>
                      <tr className="company-row" onClick={() => !searching && toggle(g.key)}>
                        <td colSpan={3}>
                          <div className="company-row__inner">
                            <button
                              className="company-row__toggle"
                              aria-expanded={open}
                              aria-label={`${open ? 'Collapse' : 'Expand'} ${g.name}`}
                              disabled={searching}
                              onClick={(e) => {
                                e.stopPropagation()
                                toggle(g.key)
                              }}
                            >
                              <PixelGlyph glyph={open ? 'arrowDown' : 'arrowRight'} />
                            </button>
                            {g.key && <CompanyLogo company={g.name} />}
                            <span className="company-row__name">{g.name}</span>
                            <span className="company-row__count">
                              {g.people.length} {g.people.length === 1 ? 'person' : 'people'}
                            </span>
                            {g.lastContact && <span className="company-row__meta">Last contact {formatDay(g.lastContact)}</span>}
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
                          const link = c.link ? contactLink(c.link) : null
                          return (
                            <tr key={c.id} className="person-row" onClick={() => setSelectedId(c.id)}>
                              <td className="crops__company">
                                <button className="link-button" onClick={() => setSelectedId(c.id)}>
                                  {c.name}
                                </button>
                                {c.role && <span className="contact-sub">{c.role}</span>}
                                {c.notes && <span className="contact-notes">{c.notes}</span>}
                              </td>
                              <td data-label="Last contact">{c.last_contacted_on ? formatDay(c.last_contacted_on) : <span className="muted">—</span>}</td>
                              <td className="crops__link">
                                {link && (
                                  <a href={link.href} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                                    {link.label} ↗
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
            initial={{ company: adding.company }}
            submitLabel="Add person"
            onSubmit={async (values) => {
              const created = await api.createContact(values)
              setContacts((list) => [created, ...list])
              setCollapsed((prev) => {
                const next = new Set(prev)
                next.delete(companyKey(created))
                return next
              })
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
