import { useEffect, useId, useRef, useState } from 'react'
import type { DownloadProgress } from '../engine/stockfishCache'
import { AlertCircleIcon, CloseIcon, DownloadIcon } from './Icons'

interface EngineDownloadDialogProps {
  open: boolean
  title: string
  description: string
  sizeBytes: number
  onDownload: (
    onProgress: (progress: DownloadProgress) => void,
    signal: AbortSignal,
  ) => Promise<void>
  onClose: () => void
  onDownloaded: () => void
}

function formatMegabytes(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(2).replace('.', ',')} MB`
}

export function EngineDownloadDialog({
  open,
  title,
  description,
  sizeBytes,
  onDownload,
  onClose,
  onDownloaded,
}: EngineDownloadDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const titleId = useId()
  const [downloading, setDownloading] = useState(false)
  const [progress, setProgress] = useState<DownloadProgress>({
    loaded: 0,
    total: sizeBytes,
    percent: 0,
  })
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) {
      return
    }
    if (open && !dialog.open) {
      dialog.showModal()
      primaryBtnRef.current?.focus()
    } else if (!open && dialog.open) {
      abortRef.current?.abort()
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) {
      return
    }
    const handleClose = () => {
      abortRef.current?.abort()
      dialog.returnValue = ''
      setError(null)
      setDownloading(false)
      setProgress({ loaded: 0, total: sizeBytes, percent: 0 })
      onClose()
    }
    const handleCancel = (event: Event) => {
      if (downloading) {
        event.preventDefault()
      }
    }
    dialog.addEventListener('close', handleClose)
    dialog.addEventListener('cancel', handleCancel)
    return () => {
      dialog.removeEventListener('close', handleClose)
      dialog.removeEventListener('cancel', handleCancel)
    }
  }, [downloading, onClose, sizeBytes])

  async function handleStartDownload() {
    setError(null)
    setDownloading(true)
    setProgress({ loaded: 0, total: sizeBytes, percent: 0 })
    const controller = new AbortController()
    abortRef.current = controller
    try {
      await onDownload((next) => setProgress(next), controller.signal)
      onDownloaded()
      dialogRef.current?.close()
    } catch (err) {
      if (controller.signal.aborted) {
        return
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir o download. Verifique a conexão e tente novamente.',
      )
      setDownloading(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      aria-labelledby={titleId}
      {...({ closedby: downloading ? 'none' : 'closerequest' } as Record<string, string>)}
    >
      <div className="modal-header">
        <h1 id={titleId} className="modal-title">
          {title}
        </h1>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-label="Fechar janela"
          disabled={downloading}
          onClick={() => dialogRef.current?.close()}
        >
          <CloseIcon size={18} />
        </button>
      </div>

      <div className="modal-body">
        <p>{description}</p>
        <p>Nas próximas partidas, ele abre direto do cache.</p>

        {downloading && (
          <div className="field-group">
            <div className="field-label">
              <span>Baixando arquivos…</span>
              <span className="mono">{progress.percent}%</span>
            </div>
            <div className="progress-track" aria-hidden="true">
              <div className="progress-fill" style={{ width: `${progress.percent}%` }} />
            </div>
            <span className="muted-text mono">
              {formatMegabytes(progress.loaded)} / {formatMegabytes(progress.total)}
            </span>
          </div>
        )}

        {error && (
          <div className="notice notice-error" role="alert">
            <AlertCircleIcon className="notice-icon" />
            <span>{error}</span>
          </div>
        )}
      </div>

      <div className="modal-actions">
        <button
          type="button"
          className="btn"
          disabled={downloading}
          onClick={() => dialogRef.current?.close()}
        >
          Cancelar
        </button>
        <button
          ref={primaryBtnRef}
          type="button"
          className="btn btn-primary"
          disabled={downloading}
          autoFocus
          onClick={handleStartDownload}
        >
          <DownloadIcon size={16} />
          {downloading ? 'Baixando…' : error ? 'Tentar novamente' : 'Baixar e continuar'}
        </button>
      </div>
    </dialog>
  )
}
