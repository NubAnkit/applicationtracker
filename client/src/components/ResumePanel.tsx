import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { api } from '../api'
import { formatTimestamp } from '../format'
import type { Resume } from '../types'

const MAX_BYTES = 5 * 1024 * 1024

// 245760 → "240 KB"
const formatSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

// Your resume, kept with the tracker: the newest upload is the current one, earlier ones stay below.
export function ResumePanel() {
  const [resumes, setResumes] = useState<Resume[] | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const load = () => api.listResumes().then(setResumes, (e: Error) => setError(e.message))

  useEffect(() => {
    load()
  }, [])

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // picking the same file again still triggers an upload
    if (!file) return
    setError(null)
    setNotice(null)
    if (file.size > MAX_BYTES) return setError('That file is too large. The limit is 5 MB.')
    setUploading(true)
    try {
      const saved = await api.uploadResume(file)
      setNotice(`Uploaded ${saved.filename}. It's now your current resume.`)
      await load()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setUploading(false)
    }
  }

  async function remove(r: Resume) {
    if (!window.confirm(`Delete ${r.filename} (uploaded ${formatTimestamp(r.uploaded_at)})?`)) return
    setError(null)
    setNotice(null)
    try {
      await api.deleteResume(r.id)
      await load()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const [current, ...earlier] = resumes ?? []

  return (
    <div className="resume">
      {resumes === null ? (
        <p className="muted">Loading…</p>
      ) : current ? (
        <div className="resume__current">
          <span className="resume__label">Current resume</span>
          <a className="resume__name" href={api.resumeFileUrl(current.id)} target="_blank" rel="noreferrer">
            {current.filename} ↗
          </a>
          <span className="muted">
            Uploaded {formatTimestamp(current.uploaded_at)} · {formatSize(current.size)}
          </span>
          <div className="resume__actions">
            <a className="btn btn--small" href={api.resumeFileUrl(current.id, true)}>
              Download
            </a>
            <button className="btn btn--small" onClick={() => remove(current)}>
              Delete
            </button>
          </div>
        </div>
      ) : (
        <p className="muted">No resume yet. Upload a PDF or Word file to keep it here.</p>
      )}

      <input ref={fileInput} type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={upload} />
      <button className="btn btn--primary" onClick={() => fileInput.current?.click()} disabled={uploading}>
        {uploading ? 'Uploading…' : current ? 'Upload a new version' : 'Upload resume'}
      </button>
      <p className="muted resume__hint">PDF or Word (.docx), up to 5 MB. Earlier versions are kept.</p>

      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      {earlier.length > 0 && (
        <details className="resume__earlier">
          <summary>Earlier versions ({earlier.length})</summary>
          <ul>
            {earlier.map((r) => (
              <li key={r.id}>
                <a href={api.resumeFileUrl(r.id)} target="_blank" rel="noreferrer">
                  {r.filename} ↗
                </a>
                <span className="muted"> · {formatTimestamp(r.uploaded_at)} · {formatSize(r.size)}</span>
                <button className="btn btn--icon btn--small" onClick={() => remove(r)} aria-label={`Delete ${r.filename}`} title="Delete">
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
