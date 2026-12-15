import { useEffect, useRef } from 'react'
import { Chessground } from 'chessground'
import type { Api } from 'chessground/api'
import type { Config } from 'chessground/config'
import type { DrawShape } from 'chessground/draw'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import '../styles/board-maestro.css'
import { BookOpenIcon } from './Icons'
import type { PlayerColor } from '../data/openings/types'
import type { PromotionPiece } from '../services/chessHelpers'
import type { MoveClassification } from '../services/gameReview'

export interface PendingPromotion {
  from: Key
  to: Key
  color: PlayerColor
}

export interface MoveBadge {
  square: Key
  classification: MoveClassification
  shortTag: string
  label: string
}

interface ChessBoardProps {
  fen: string
  orientation: PlayerColor
  turnColor?: PlayerColor
  dests?: Map<Key, Key[]>
  movableColor?: PlayerColor | 'both' | undefined
  lastMove?: [Key, Key]
  check?: PlayerColor | boolean
  drawableShapes?: DrawShape[]
  moveBadge?: MoveBadge | null
  viewOnly?: boolean
  staticPreview?: boolean
  syncNonce?: number
  onMove?: (from: Key, to: Key) => void
  pendingPromotion?: PendingPromotion | null
  onSelectPromotion?: (piece: PromotionPiece) => void
  onCancelPromotion?: () => void
}

const PROMOTION_OPTIONS: { piece: PromotionPiece; label: string }[] = [
  { piece: 'q', label: 'Dama' },
  { piece: 'r', label: 'Torre' },
  { piece: 'b', label: 'Bispo' },
  { piece: 'n', label: 'Cavalo' },
]

const BOARD_BRUSHES = {
  green: { key: 'g', color: '#f0a01c', opacity: 0.9, lineWidth: 10 },
  red: { key: 'r', color: '#dc3545', opacity: 0.9, lineWidth: 10 },
  blue: { key: 'b', color: '#3b82f6', opacity: 0.9, lineWidth: 10 },
  yellow: { key: 'y', color: '#2f9e44', opacity: 0.9, lineWidth: 10 },
  demo: { key: 'demo', color: '#2f9e44', opacity: 0.88, lineWidth: 10 },
  hint: { key: 'hint', color: '#f0a01c', opacity: 0.92, lineWidth: 10 },
}

export function ChessBoard({
  fen,
  orientation,
  turnColor = 'white',
  dests,
  movableColor,
  lastMove,
  check = false,
  drawableShapes = [],
  moveBadge = null,
  viewOnly = false,
  staticPreview = false,
  syncNonce = 0,
  onMove,
  pendingPromotion,
  onSelectPromotion,
  onCancelPromotion,
}: ChessBoardProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const apiRef = useRef<Api | null>(null)
  const onMoveRef = useRef(onMove)
  const prevFenRef = useRef<string | null>(null)
  const prevSyncNonceRef = useRef<number>(syncNonce)

  useEffect(() => {
    onMoveRef.current = onMove
  }, [onMove])

  useEffect(() => {
    const el = hostRef.current
    if (!el) {
      return
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    prevFenRef.current = null

    const cg = Chessground(el, {
      orientation,
      coordinates: true,
      viewOnly: staticPreview,
      disableContextMenu: !staticPreview,
      highlight: {
        lastMove: true,
        check: true,
      },
      animation: {
        enabled: !reducedMotion,
        duration: 300,
      },
      movable: {
        free: false,
        events: {
          after: (orig, dest) => {
            onMoveRef.current?.(orig, dest)
          },
        },
      },
      drawable: {
        enabled: !staticPreview,
        visible: true,
        eraseOnClick: true,
        defaultSnapToValidMove: true,
        brushes: BOARD_BRUSHES,
      },
    })

    apiRef.current = cg

    return () => {
      cg.destroy()
      apiRef.current = null
    }
  }, [orientation, staticPreview])

  useEffect(() => {
    const cg = apiRef.current
    if (!cg) {
      return
    }

    const fenChanged = prevFenRef.current !== fen || prevSyncNonceRef.current !== syncNonce
    prevFenRef.current = fen
    prevSyncNonceRef.current = syncNonce

    const config: Config = {
      turnColor,
      viewOnly: staticPreview,
      lastMove,
      check,
      movable: {
        free: false,
        color: viewOnly || staticPreview ? undefined : movableColor,
        dests: viewOnly || staticPreview ? new Map() : dests,
        showDests: !viewOnly && !staticPreview,
      },
      drawable: {
        autoShapes: drawableShapes,
      },
    }

    if (fenChanged) {
      config.fen = fen
    }

    cg.set(config)
  }, [
    fen,
    orientation,
    turnColor,
    dests,
    movableColor,
    lastMove,
    check,
    drawableShapes,
    viewOnly,
    staticPreview,
    syncNonce,
  ])

  const promoColorPrefix = pendingPromotion?.color === 'black' ? 'b' : 'w'

  const badgeStyle = (() => {
    if (!moveBadge || moveBadge.square.length < 2) {
      return null
    }
    const fileIdx = moveBadge.square.charCodeAt(0) - 97
    const rankIdx = Number.parseInt(moveBadge.square[1], 10) - 1
    if (fileIdx < 0 || fileIdx > 7 || rankIdx < 0 || rankIdx > 7) {
      return null
    }
    const col = orientation === 'white' ? fileIdx : 7 - fileIdx
    const row = orientation === 'white' ? 7 - rankIdx : rankIdx
    const left = col === 7 ? 'calc(100% - 3px)' : `${(col + 1) * 12.5}%`
    const top = row === 0 ? '3px' : `${row * 12.5}%`
    const tx = col === 7 ? '-100%' : '-58%'
    const ty = row === 0 ? '0%' : '-42%'
    return {
      left,
      top,
      transform: `translate(${tx}, ${ty})`,
    }
  })()

  return (
    <div className={`board-shell${viewOnly || staticPreview ? ' board-locked' : ''}`}>
      <div ref={hostRef} role="region" aria-label="Tabuleiro de xadrez" />
      {moveBadge && badgeStyle && (
        <div
          className={`board-move-badge board-move-badge--${moveBadge.classification}`}
          style={badgeStyle}
          title={moveBadge.label}
          aria-label={`Classificação do lance: ${moveBadge.label}`}
        >
          {moveBadge.classification === 'book' ? (
            <BookOpenIcon size={13} />
          ) : (
            moveBadge.shortTag
          )}
        </div>
      )}
      {pendingPromotion && onSelectPromotion && (
        <div
          className="promotion-overlay"
          role="group"
          aria-label="Escolher peça de promoção"
        >
          <div className="promotion-panel">
            <p className="promotion-title">Promover peão para:</p>
            <div className="promotion-choices">
              {PROMOTION_OPTIONS.map(({ piece, label }) => (
                <button
                  key={piece}
                  type="button"
                  className="promotion-btn"
                  aria-label={label}
                  onClick={() => onSelectPromotion(piece)}
                >
                  <img
                    src={`/pieces/maestro/${promoColorPrefix}${piece.toUpperCase()}.svg`}
                    alt={label}
                  />
                </button>
              ))}
            </div>
            {onCancelPromotion && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onCancelPromotion}>
                Cancelar
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
