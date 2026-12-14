import { useEffect, useId, useRef } from 'react'
import { CloseIcon } from './Icons'

interface AboutDialogProps {
  open: boolean
  onClose: () => void
}

export function AboutDialog({ open, onClose }: AboutDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) {
      return
    }
    if (open && !dialog.open) {
      dialog.showModal()
      closeBtnRef.current?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) {
      return
    }
    const handleClose = () => {
      dialog.returnValue = ''
      onClose()
    }
    dialog.addEventListener('close', handleClose)
    return () => {
      dialog.removeEventListener('close', handleClose)
    }
  }, [onClose])

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          dialogRef.current.close()
        }
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="modal-header">
        <h1 id={titleId} className="modal-title">
          Sobre e créditos
        </h1>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-label="Fechar janela"
          onClick={() => dialogRef.current?.close()}
        >
          <CloseIcon size={18} />
        </button>
      </div>

      <div className="modal-body">
        <p>
          O ebaTutor é um projeto aberto e gratuito para memorizar aberturas com revisão diária e
          jogar contra o Stockfish direto no navegador.
        </p>

        <ul className="credits-list">
          <li>
            <strong>Peças Maestro:</strong> criadas por sadsnake1 (via Lichess), sob licença{' '}
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              target="_blank"
              rel="noreferrer"
            >
              CC BY-SA 4.0
            </a>
            .
          </li>
          <li>
            <strong>Engine Stockfish 19 WASM:</strong> stockfish.js / Stockfish Team, sob licença{' '}
            <a
              href="https://www.gnu.org/licenses/gpl-3.0.html"
              target="_blank"
              rel="noreferrer"
            >
              GPL-3.0
            </a>
            .
          </li>
          <li>
            <strong>Maia Chess:</strong> modelos humanos (1100–1900) pelo CSSLab / Universidade de
            Toronto, via{' '}
            <a href="https://huggingface.co/lczerolens" target="_blank" rel="noreferrer">
              lczerolens
            </a>
            .
          </li>
          <li>
            <strong>Leela Chess Zero (Lc0) &amp; ONNX Runtime Web:</strong> redes neurais abertas
            (GPL-3.0) executadas no navegador via ONNX Runtime Web (MIT).
          </li>
          <li>
            <strong>Tabuleiro Chessground:</strong> biblioteca do Lichess, sob licença GPL-3.0.
          </li>
          <li>
            <strong>Sons padrão:</strong> pacote de áudio do Lichess (lila), sob licença GPL-3.0.
          </li>
        </ul>
      </div>

      <div className="modal-actions">
        <button
          ref={closeBtnRef}
          type="button"
          className="btn btn-primary"
          autoFocus
          onClick={() => dialogRef.current?.close()}
        >
          Fechar
        </button>
      </div>
    </dialog>
  )
}
