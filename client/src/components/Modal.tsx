import { useEffect, useRef, type ReactNode } from 'react'
import { Panel } from './Panel'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
}

// Native <dialog>: handles focus trapping and Esc. Clicking the backdrop also closes it.
export function Modal({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="modal"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <Panel
        title={title}
        className="modal__panel"
        actions={
          <button className="btn btn--icon" onClick={onClose} aria-label="Close">
            ✕
          </button>
        }
      >
        <div className="modal__body">{children}</div>
      </Panel>
    </dialog>
  )
}
