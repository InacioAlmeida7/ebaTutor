import { EBA_AVATAR_URL, type EbaMood } from '../services/ebaMascot'

interface EbaTutorCardProps {
  mood: EbaMood
  message: string
  moveTag?: string
  compact?: boolean
  actionLabel?: string
  onAction?: () => void
}

const MOOD_META: Record<EbaMood, { alt: string; tag: string }> = {
  goofy: { alt: 'Eba tutor', tag: 'Tutor' },
  disappointed: { alt: 'Eba desapontado', tag: 'Desapontado' },
  disturbed: { alt: 'Eba perturbado', tag: 'Sem paciência' },
}

export function EbaTutorCard({
  mood,
  message,
  moveTag,
  compact = false,
  actionLabel,
  onAction,
}: EbaTutorCardProps) {
  const meta = MOOD_META[mood]
  const cardClass = [
    'eba-stage',
    compact ? 'eba-stage--compact' : '',
    mood === 'disappointed' ? 'eba-stage--disappointed' : '',
    mood === 'disturbed' ? 'eba-stage--disturbed' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={cardClass} data-eba-mood={mood}>
      <div className="eba-figure">
        <img
          className="eba-avatar"
          src={EBA_AVATAR_URL[mood]}
          alt={meta.alt}
          width={compact ? 68 : 104}
          height={compact ? 76 : 114}
        />
      </div>
      <div className="eba-bubble">
        <div className="eba-header">
          <div className="eba-identity">
            <span className="eba-name">Eba</span>
            <span className="eba-state-tag">{meta.tag}</span>
          </div>
          <div className="eba-header-right">
            {moveTag && <span className="theory-move-tag mono">{moveTag}</span>}
            {actionLabel && onAction && (
              <button
                type="button"
                className="btn btn-ghost btn-sm eba-alt-btn"
                onClick={onAction}
              >
                {actionLabel}
              </button>
            )}
          </div>
        </div>
        <p className="eba-text">{message}</p>
      </div>
    </div>
  )
}
