import { Chess } from 'chess.js'
import { findBookMove } from '../data/openingBook'
import type { PlayerColor } from '../data/openings/types'
import type { EngineEval } from '../engine/evalTypes'

export type MoveClassification =
  | 'book'
  | 'best'
  | 'excellent'
  | 'good'
  | 'meh'
  | 'mistake'
  | 'blunder'

export interface MoveClassificationMeta {
  label: string
  shortTag: string
}

export const MOVE_CLASSIFICATION_ORDER: MoveClassification[] = [
  'book',
  'best',
  'excellent',
  'good',
  'meh',
  'mistake',
  'blunder',
]

export const MOVE_CLASSIFICATION_META: Record<MoveClassification, MoveClassificationMeta> = {
  book: { label: 'Jogada de livro', shortTag: 'Livro' },
  best: { label: 'Melhor lance', shortTag: '!!' },
  excellent: { label: 'Excelente lance', shortTag: '!' },
  good: { label: 'Lance bom', shortTag: '✓' },
  meh: { label: 'Fede nem cheira', shortTag: '?!' },
  mistake: { label: 'Deu molin', shortTag: '?' },
  blunder: { label: 'Cagou no pau', shortTag: '??' },
}

export interface ReviewedPly {
  ply: number
  san: string
  uci: string
  mover: PlayerColor
  classification: MoveClassification
  label: string
  bookName?: string
  cpLoss: number
  evalBefore: EngineEval
  evalAfter: EngineEval
  bestMoveUci: string | null
  bestMoveSan: string | null
}

export interface ReviewSummary {
  counts: Record<MoveClassification, number>
  totalMoves: number
}

export function evalToMoverCp(evalData: EngineEval, mover: PlayerColor): number {
  const sign = mover === 'white' ? 1 : -1
  if (evalData.mateIn !== null) {
    if (evalData.mateIn === 0) {
      return evalData.whiteWinProb >= 0.5 ? 4000 * sign : -4000 * sign
    }
    const whiteMateScore = evalData.mateIn > 0 ? 4000 : -4000
    return whiteMateScore * sign
  }
  const rawCp = evalData.scoreCp ?? 0
  const capped = Math.max(-3000, Math.min(3000, rawCp))
  return capped * sign
}

export function classifyReviewedMove(params: {
  playedUci: string
  bestMoveUci: string | null
  evalBefore: EngineEval
  evalAfter: EngineEval
  mover: PlayerColor
  isCheckmate?: boolean
  fenBefore?: string
}): { classification: MoveClassification; label: string; cpLoss: number; bookName?: string } {
  const normalizedPlayed = params.playedUci.trim().toLowerCase()

  if (params.fenBefore && !params.isCheckmate) {
    const bookHit = findBookMove(params.fenBefore, normalizedPlayed)
    if (bookHit) {
      return {
        classification: 'book',
        label: MOVE_CLASSIFICATION_META.book.label,
        cpLoss: 0,
        bookName: bookHit.openingName,
      }
    }
  }

  if (params.isCheckmate) {
    return {
      classification: 'best',
      label: MOVE_CLASSIFICATION_META.best.label,
      cpLoss: 0,
    }
  }

  const beforeCp = evalToMoverCp(params.evalBefore, params.mover)
  const afterCp = evalToMoverCp(params.evalAfter, params.mover)
  const cpLoss = Math.max(0, Math.round(beforeCp - afterCp))

  const normalizedBest = params.bestMoveUci?.trim().toLowerCase() ?? null

  if (normalizedBest && normalizedPlayed === normalizedBest) {
    return {
      classification: 'best',
      label: MOVE_CLASSIFICATION_META.best.label,
      cpLoss,
    }
  }

  const moverHadMate =
    params.evalBefore.mateIn !== null &&
    (params.mover === 'white' ? params.evalBefore.mateIn > 0 : params.evalBefore.mateIn < 0)
  const moverStillHasMate =
    params.evalAfter.mateIn !== null &&
    (params.mover === 'white' ? params.evalAfter.mateIn > 0 : params.evalAfter.mateIn < 0)
  const opponentHadMate =
    params.evalBefore.mateIn !== null &&
    (params.mover === 'white' ? params.evalBefore.mateIn < 0 : params.evalBefore.mateIn > 0)
  const opponentNowHasMate =
    params.evalAfter.mateIn !== null &&
    (params.mover === 'white' ? params.evalAfter.mateIn < 0 : params.evalAfter.mateIn > 0)

  if ((moverHadMate && !moverStillHasMate) || (!opponentHadMate && opponentNowHasMate)) {
    return {
      classification: 'blunder',
      label: MOVE_CLASSIFICATION_META.blunder.label,
      cpLoss,
    }
  }

  let classification: MoveClassification
  if (cpLoss <= 10) {
    classification = 'best'
  } else if (cpLoss <= 25) {
    classification = 'excellent'
  } else if (cpLoss <= 55) {
    classification = 'good'
  } else if (cpLoss <= 100) {
    classification = 'meh'
  } else if (cpLoss <= 200) {
    classification = 'mistake'
  } else {
    classification = 'blunder'
  }

  return {
    classification,
    label: MOVE_CLASSIFICATION_META[classification].label,
    cpLoss,
  }
}

export function summarizePlayerReview(
  plies: ReviewedPly[],
  playerColor: PlayerColor,
): ReviewSummary {
  const counts: Record<MoveClassification, number> = {
    book: 0,
    best: 0,
    excellent: 0,
    good: 0,
    meh: 0,
    mistake: 0,
    blunder: 0,
  }
  let totalMoves = 0
  for (const ply of plies) {
    if (ply.mover === playerColor) {
      counts[ply.classification] += 1
      totalMoves += 1
    }
  }
  return { counts, totalMoves }
}

export function uciToSan(fen: string, uci: string | null): string | null {
  if (!uci || uci.length < 4) {
    return null
  }
  try {
    const chess = new Chess(fen)
    const from = uci.slice(0, 2)
    const to = uci.slice(2, 4)
    const promotion = uci.length >= 5 ? uci[4] : undefined
    const move = chess.move(promotion ? { from, to, promotion } : { from, to })
    return move ? move.san : null
  } catch {
    return null
  }
}

export function evaluateTerminalPosition(chess: Chess): EngineEval | null {
  if (chess.isCheckmate()) {
    // Side to move is checkmated, so previous mover won
    const whiteWon = chess.turn() === 'b'
    return {
      scoreCp: null,
      mateIn: 0,
      whiteWinProb: whiteWon ? 1 : 0,
      bestMove: null,
    }
  }
  if (chess.isDraw()) {
    return {
      scoreCp: 0,
      mateIn: null,
      whiteWinProb: 0.5,
      bestMove: null,
    }
  }
  return null
}
