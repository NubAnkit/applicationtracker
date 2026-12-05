import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api'
import { formatTimestamp } from '../format'
import type { SavedLink } from '../types'
import { CompanyLogo } from './CompanyLogo'
import { JobBoardBrowser } from './JobBoardBrowser'

interface Props {
  onApply: (link: SavedLink) => void
  onCount: (count: number) => void // the number of saved links, whenever it changes
  refreshKey: number // bump to reload, e.g. after an application is planted
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

// Job links saved to apply to later. Planting an application with the same link removes it (server side).
export function SeedBag({ onApply, onCount, refreshKey }: Props) {
  const [links, setLinks] = useState<SavedLink[]>([])
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  // The toast clears itself after a few seconds.
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(timer)
  }, [toast])

  const load = () =>
    api.listSavedLinks().then(
      (list) => {
        setLinks(list)
        onCount(list.length)
      },
      (e: Error) => setNotice({ tone: 'error', text: e.message }),
    )

  // Reload on mount and whenever refreshKey changes (e.g. after an application is planted).
  useEffect(() => {
    let current = true
    api.listSavedLinks().then(
      (list) => {
        if (!current) return
        setLinks(list)
        onCount(list.length)
      },
      (e: Error) => current && setNotice({ tone: 'error', text: e.message }),
    )
    return () => {
      current = false
    }
  }, [refreshKey, onCount])

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setNotice(null)
    try {
      const r = await api.saveLinks(text)
      await load()
      setText('')
      const parts = [`Saved ${r.added} link${r.added === 1 ? '' : 's'}`]
      if (r.skipped) parts.push(`skipped ${r.skipped} already saved or applied to`)
      let message = parts.join(', ') + '.'
      // Saved anyway, but flagged: the same job may already be tracked under a different link.
      if (r.similar?.length) {
        const names = r.similar.map((s) => `${s.company} · ${s.position} (${s.kind === 'applied' ? 'applied' : 'saved'})`).join('; ')
        message += ` ${r.similar.length === 1 ? 'One looks like' : `${r.similar.length} look like`} a job you already have under another link: ${names}.`
      }
      setNotice({ tone: 'ok', text: message })
      if (r.rateLimited) {
        const n = r.rateLimited === 1 ? '1 link' : `${r.rateLimited} links`
        setToast(`LinkedIn is limiting requests, so ${n} saved without company or title. Wait a minute before pasting more.`)
      }
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  async function remove(link: SavedLink) {
    setLinks((list) => list.filter((l) => l.id !== link.id))
    onCount(links.length - 1)
    try {
      await api.deleteSavedLink(link.id)
    } catch (e) {
      setNotice({ tone: 'error', text: (e as Error).message })
      load()
    }
  }

  return (
    <>
      <p className="seedbag__intro muted">Links you mean to apply to. Planting an application with the same link takes it off this list.</p>
      <form className="seedbag__form" onSubmit={save}>
        <textarea
          className="input"
          rows={2}
          required
          aria-label="Job links to apply to later"
          placeholder="Paste job links to apply to later, one per line…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn" disabled={saving}>
          {saving ? 'Saving…' : 'Save for later'}
        </button>
      </form>
      <p className="seedbag__hint muted">
        Note: LinkedIn only lets about two links through at a time. Paste LinkedIn links a couple at a time, a minute apart, so they keep their company and title.
      </p>
      {notice && <p className={notice.tone === 'error' ? 'error' : 'notice'}>{notice.text}</p>}

      {links.length > 0 && (
        <ul className="seedbag__list">
          {links.map((l) => (
            <li key={l.id} className="seedbag__item">
              <CompanyLogo company={l.company ?? hostOf(l.url)} link={l.url} size={20} />
              <div className="seedbag__main">
                <a href={l.url} target="_blank" rel="noreferrer" className="seedbag__title">
                  {l.company || l.position ? (
                    <>
                      <strong>{l.company ?? hostOf(l.url)}</strong>
                      {l.position && <span> · {l.position}</span>}
                    </>
                  ) : (
                    <strong>{hostOf(l.url)}</strong>
                  )}
                  {' '}↗
                </a>
                <span className="seedbag__meta">
                  Saved {formatTimestamp(l.created_at)}
                  {!l.company && !l.position && ' · this site didn’t share details, so fill them in when you apply'}
                </span>
              </div>
              <button className="btn btn--small btn--primary" onClick={() => onApply(l)}>
                Applied ✓
              </button>
              <button className="btn btn--icon btn--small" onClick={() => remove(l)} aria-label={`Remove ${l.company ?? hostOf(l.url)}`}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      <JobBoardBrowser onSaved={load} />

      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <button className="btn btn--icon btn--small" onClick={() => setToast(null)} aria-label="Dismiss">
            ✕
          </button>
        </div>
      )}
    </>
  )
}
