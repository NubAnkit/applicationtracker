import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api'
import type { StageKey } from '../stages'
import type { Profile } from '../types'
import { CropIcon } from './CropIcon'
import { Panel } from './Panel'

// Each farmer gets a crop so the buttons are easy to tell apart.
const CROPS: StageKey[] = ['interviewing', 'offer', 'screen', 'wishlist', 'oa', 'applied']

export function ProfilePicker({ onPicked }: { onPicked: (p: Profile) => void }) {
  const [profiles, setProfiles] = useState<Pick<Profile, 'id' | 'name'>[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.listProfiles().then(
      (list) => {
        setProfiles(list)
        setAdding(list.length === 0)
      },
      (e: Error) => setError(e.message),
    )
  }, [])

  async function pick(id: number) {
    setBusy(true)
    setError(null)
    try {
      onPicked(await api.selectProfile(id))
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  async function create(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      onPicked(await api.createProfile(name))
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <Panel title="Who's farming?" className="picker">
      {profiles === null && !error && <p className="muted">Loading…</p>}
      {profiles && profiles.length > 0 && (
        <ul className="picker__list">
          {profiles.map((p, i) => (
            <li key={p.id}>
              <button className="picker__farmer" onClick={() => pick(p.id)} disabled={busy}>
                <CropIcon stage={CROPS[i % CROPS.length]} size={64} />
                <span>{p.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <form className="picker__new" onSubmit={create}>
          <label htmlFor="new-farmer">{profiles?.length ? 'New farmer' : 'Create your profile'}</label>
          <div className="autofill__row">
            <input
              id="new-farmer"
              className="input"
              placeholder="Your name"
              maxLength={30}
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit" className="btn btn--primary" disabled={busy}>
              Start farming
            </button>
          </div>
        </form>
      ) : (
        profiles && (
          <button className="link-button picker__add" onClick={() => setAdding(true)}>
            + New farmer
          </button>
        )
      )}

      {error && <p className="error">{error}</p>}
    </Panel>
  )
}
