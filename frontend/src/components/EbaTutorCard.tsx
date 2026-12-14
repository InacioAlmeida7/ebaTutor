import { EBA_AVATAR_URL, type EbaMood } from '../services/ebaMascot'

interface EbaTutorCardProps {
  mood: EbaMood
  message: string
  moveTag?: string
  compact?: boolean
  actionLabel?: string
  onAction?: () => void
}

export function EbaTutorCard({
  mood,
  message,
  moveTag,
  compact = false,
  actionLabel,
  onAction,
}: EbaTutorCardProps) {
  const isDisturbed = mood === 'disturbed'
  const cardClass = [
    'eba-card',
    compact ? 'eba-card--compact' : '',
    isDisturbed ? 'eba-card--disturbed' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={cardClass} data-eba-mood={mood}>
      <img
        className="eba-avatar"
        src={EBA_AVATAR_URL[mood]}
        alt={isDisturbed ? 'Eba perturbado' : 'Eba tutor'}
        width={compact ? 48 : 64}
        height={compact ? 48 : 64}
      />
      <div className="eba-body">
        <div className="eba-header">
          <div className="eba-identity">
            <span className="eba-name">Eba</span>
            <span className="eba-state-tag">
              {isDisturbed ? 'Sem paciência' : 'Tutor'}
            </span>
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
