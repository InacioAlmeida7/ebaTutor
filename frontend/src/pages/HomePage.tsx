import { ChessBoard } from '../components/ChessBoard'
import { BookOpenIcon, CheckIcon, CpuIcon, FlameIcon } from '../components/Icons'
import { OPENINGS } from '../data/openings'
import { createGameFromOpening } from '../services/chessHelpers'
import {
  getEffectiveStreak,
  getOpeningDailyState,
  getTotalMasteredLines,
  type UserProgress,
} from '../services/progressService'

interface HomePageProps {
  progress: UserProgress
  onNavigateLearn: (openingId?: string) => void
  onNavigatePlay: () => void
}

const PREVIEW_ITALIAN = createGameFromOpening('italian')
const PREVIEW_FEN = PREVIEW_ITALIAN.chess.fen()

export function HomePage({ progress, onNavigateLearn, onNavigatePlay }: HomePageProps) {
  const totals = getTotalMasteredLines(progress)
  const effectiveStreak = getEffectiveStreak(progress)

  return (
    <section className="home-hero" aria-label="Início">
      <div className="board-column">
        <ChessBoard
          fen={PREVIEW_FEN}
          orientation="white"
          lastMove={PREVIEW_ITALIAN.lastMove}
          viewOnly
          staticPreview
        />
        <p className="muted-text mono">1.e4 e5 2.Nf3 Nc6 3.Bc4 — Abertura Italiana</p>
      </div>

      <div className="panel-column">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h1 className="home-title">Treine aberturas todo dia e jogue contra o Stockfish.</h1>
          <p className="home-lead">
            Memorize as linhas principais passo a passo. Todo dia o treino recomeça pela linha 1 e
            só libera uma nova variante quando você acerta sem errar.
          </p>

          <div className="home-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigateLearn()}
            >
              <BookOpenIcon size={18} />
              Continuar treino diário
            </button>
            <button type="button" className="btn" onClick={onNavigatePlay}>
              <CpuIcon size={18} />
              Jogar contra Stockfish
            </button>
          </div>
        </div>

        <div className="summary-strip">
          <div className="summary-item">
            <FlameIcon size={17} />
            <span>
              <strong className="tabular">{effectiveStreak}</strong>{' '}
              {effectiveStreak === 1 ? 'dia seguido' : 'dias seguidos'}
            </span>
          </div>
          <div className="summary-item">
            <CheckIcon size={17} />
            <span>
              <strong className="tabular">
                {totals.mastered}/{totals.total}
              </strong>{' '}
              linhas dominadas
            </span>
          </div>
        </div>

        <div className="opening-list" aria-label="Aberturas disponíveis">
          {OPENINGS.map((opening) => {
            const opProgress = progress.openings[opening.id]
            const masteredCount = opProgress?.masteredLineIds.length ?? 0
            const daily = getOpeningDailyState(progress, opening)
            const colorLabel = opening.playerColor === 'white' ? 'Brancas' : 'Pretas'
            const statusText = daily.allUnlockedReviewedToday
              ? 'Revisão de hoje concluída'
              : `${daily.pendingReviewIds.length} ${daily.pendingReviewIds.length === 1 ? 'linha para revisar' : 'linhas para revisar'}`

            return (
              <button
                key={opening.id}
                type="button"
                className="opening-row"
                onClick={() => onNavigateLearn(opening.id)}
              >
                <div className="opening-row-meta">
                  <span className="opening-row-title">
                    {opening.name} ({colorLabel})
                  </span>
                  <span className="opening-row-sub">{statusText}</span>
                </div>
                <span className="opening-badge tabular">
                  {masteredCount}/{opening.lines.length} linhas
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
