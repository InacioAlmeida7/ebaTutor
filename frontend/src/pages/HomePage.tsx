import { ChessBoard } from '../components/ChessBoard'
import { EbaTutorCard } from '../components/EbaTutorCard'
import {
  ActivityIcon,
  BookOpenIcon,
  CheckIcon,
  CpuIcon,
  FlameIcon,
} from '../components/Icons'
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
  onNavigateAnalysis: () => void
}

const PREVIEW_ITALIAN = createGameFromOpening('italian')
const PREVIEW_FEN = PREVIEW_ITALIAN.chess.fen()

export function HomePage({
  progress,
  onNavigateLearn,
  onNavigatePlay,
  onNavigateAnalysis,
}: HomePageProps) {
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
        <div className="home-intro">
          <h1 className="home-title">
            Treine aberturas todo dia e jogue contra engines no navegador.
          </h1>
          <p className="home-lead">
            O <strong>ebaTutor</strong> é um espaço gratuito para memorizar linhas clássicas de
            abertura com revisão diária e testar suas ideias contra Stockfish 19, Maia Chess e
            Leela Chess Zero sem instalar nada.
          </p>

          <div className="home-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigateLearn()}
            >
              <BookOpenIcon size={18} />
              Começar a aprender
            </button>
            <button type="button" className="btn" onClick={onNavigatePlay}>
              <CpuIcon size={18} />
              Jogar contra engines
            </button>
            <button type="button" className="btn" onClick={onNavigateAnalysis}>
              <ActivityIcon size={18} />
              Tabuleiro de Análise
            </button>
          </div>

          <EbaTutorCard
            mood="goofy"
            compact
            message="oi amigao!! eu sou o Eba, teu tutor de xadres!! vem aprende a mexer o piao, o ponei e a ralinha comigo au au!!"
          />
        </div>

        <div className="home-highlights" aria-label="Recursos do ebaTutor">
          <div className="home-highlight-card">
            <div className="home-highlight-title">
              <BookOpenIcon size={16} />
              <span>{totals.total} variantes comentadas</span>
            </div>
            <p className="home-highlight-desc">
              Revisão diária a partir da linha 1. Acerte sem erros para desbloquear novas variantes.
            </p>
          </div>
          <div className="home-highlight-card">
            <div className="home-highlight-title">
              <CpuIcon size={16} />
              <span>Engines locais</span>
            </div>
            <p className="home-highlight-desc">
              Stockfish 19, Maia Chess (1100–1900) e Lc0 direto no cache do navegador.
            </p>
          </div>
          <div className="home-highlight-card">
            <div className="home-highlight-title">
              <ActivityIcon size={16} />
              <span>Análise e Engine × Engine</span>
            </div>
            <p className="home-highlight-desc">
              Modo à parte para mover Brancas e Pretas, explorar variantes e duelar engines ao vivo.
            </p>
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
