import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { CropIcon } from './CropIcon'
import { Panel } from './Panel'

export function Login({ onLoggedIn }: { onLoggedIn: () => void }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.login(password)
      onLoggedIn()
    } catch (err) {
      setError((err as Error).message)
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel title="Farm Gate" className="login">
      <form className="login__form" onSubmit={handleSubmit}>
        <CropIcon stage="wishlist" size={72} />
        <p>Enter the password to tend your fields.</p>
        <div className="field">
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            type="password"
            className="input"
            autoComplete="current-password"
            autoFocus
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="btn btn--primary" disabled={busy}>
          {busy ? 'Opening…' : 'Open the gate'}
        </button>
      </form>
    </Panel>
  )
}
