import type { PlayerColor } from '../data/openings/types'
import { formatEvalLabel, type EngineEval } from '../engine/evalTypes'

interface EvalBarProps {
  evalData: EngineEval | null
  orientation: PlayerColor
  loading?: boolean
}

export function EvalBar({ evalData, orientation, loading = false }: EvalBarProps) {
  const whiteProb = evalData ? Math.max(0, Math.min(1, evalData.whiteWinProb)) : 0.5
  const whitePercent = Math.round(whiteProb * 1000) / 10
  const label = formatEvalLabel(evalData)
  const whiteAhead = whiteProb >= 0.5
  const placeLabelAtBottom = orientation === 'white' ? whiteAhead : !whiteAhead

  return (
    <div
      className={`eval-bar${orientation === 'black' ? ' eval-bar--flipped' : ''}${loading ? ' eval-bar--loading' : ''}`}
      role="meter"
      aria-label="Avaliação da posição"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(whitePercent)}
      aria-valuetext={label}
      title={`Avaliação: ${label}`}
    >
      <div
        className="eval-bar-white"
        style={{ height: `${whitePercent}%` }}
      />
      <span
        className={`eval-bar-label mono ${placeLabelAtBottom ? 'eval-bar-label--bottom' : 'eval-bar-label--top'} ${whiteAhead ? 'eval-bar-label--on-white' : 'eval-bar-label--on-dark'}`}
      >
        {label}
      </span>
    </div>
  )
}
