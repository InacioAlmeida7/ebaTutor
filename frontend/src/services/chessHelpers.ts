import { Chess, type PieceSymbol, type Square } from 'chess.js'
import type { Key } from 'chessground/types'
import { getOpeningById } from '../data/openings'
import type { PlayerColor } from '../data/openings/types'

export type PromotionPiece = Exclude<PieceSymbol, 'p' | 'k'>

export const LEARN_REPLY_DELAY_MS = 700

export interface MovePair {
  moveNumber: number
  white: string
  black?: string
}

export interface GameStatusInfo {
  isOver: boolean
  winner: PlayerColor | 'draw' | null
  reasonLabel: string
  resultTag: '1-0' | '0-1' | '1/2-1/2' | '*'
}

export function getLegalDests(chess: Chess): Map<Key, Key[]> {
  const dests = new Map<Key, Key[]>()
  const moves = chess.moves({ verbose: true })
  for (const move of moves) {
    const existing = dests.get(move.from as Key)
    if (existing) {
      existing.push(move.to as Key)
    } else {
      dests.set(move.from as Key, [move.to as Key])
    }
  }
  return dests
}

export function isPromotionMove(chess: Chess, from: Key, to: Key): boolean {
  const piece = chess.get(from as Square)
  if (!piece || piece.type !== 'p') {
    return false
  }
  const targetRank = to[1]
  if ((piece.color === 'w' && targetRank !== '8') || (piece.color === 'b' && targetRank !== '1')) {
    return false
  }
  return chess
    .moves({ square: from as Square, verbose: true })
    .some((m) => m.to === to && Boolean(m.promotion))
}

export function applyUciMove(
  chess: Chess,
  uci: string,
): { from: Key; to: Key; san: string; captured?: string; flags: string } | null {
  const clean = uci.trim()
  if (clean.length < 4 || clean.length > 5) {
    return null
  }
  const from = clean.slice(0, 2) as Square
  const to = clean.slice(2, 4) as Square
  const promotion = clean.length === 5 ? (clean[4] as PromotionPiece) : undefined
  try {
    const result = chess.move(promotion ? { from, to, promotion } : { from, to })
    if (!result) {
      return null
    }
    return {
      from: result.from as Key,
      to: result.to as Key,
      san: result.san,
      captured: result.captured,
      flags: result.flags,
    }
  } catch {
    return null
  }
}

export function getGameStatus(chess: Chess, resignedBy?: PlayerColor | null): GameStatusInfo {
  if (resignedBy) {
    const winner: PlayerColor = resignedBy === 'white' ? 'black' : 'white'
    return {
      isOver: true,
      winner,
      reasonLabel: resignedBy === 'white' ? 'Brancas desistiram' : 'Pretas desistiram',
      resultTag: winner === 'white' ? '1-0' : '0-1',
    }
  }

  if (chess.isCheckmate()) {
    const winner: PlayerColor = chess.turn() === 'w' ? 'black' : 'white'
    return {
      isOver: true,
      winner,
      reasonLabel: `Xeque-mate — ${winner === 'white' ? 'Brancas vencem' : 'Pretas vencem'}`,
      resultTag: winner === 'white' ? '1-0' : '0-1',
    }
  }

  if (chess.isStalemate()) {
    return {
      isOver: true,
      winner: 'draw',
      reasonLabel: 'Empate por afogamento',
      resultTag: '1/2-1/2',
    }
  }

  if (chess.isThreefoldRepetition()) {
    return {
      isOver: true,
      winner: 'draw',
      reasonLabel: 'Empate por repetição tripla',
      resultTag: '1/2-1/2',
    }
  }

  if (chess.isInsufficientMaterial()) {
    return {
      isOver: true,
      winner: 'draw',
      reasonLabel: 'Empate por material insuficiente',
      resultTag: '1/2-1/2',
    }
  }

  if (chess.isDraw()) {
    return {
      isOver: true,
      winner: 'draw',
      reasonLabel: 'Empate pela regra dos 50 lances',
      resultTag: '1/2-1/2',
    }
  }

  return {
    isOver: false,
    winner: null,
    reasonLabel: chess.inCheck() ? 'Xeque' : '',
    resultTag: '*',
  }
}

export function createGameFromOpening(openingId?: string | null): {
  chess: Chess
  lastMove?: [Key, Key]
} {
  const chess = new Chess()
  if (!openingId || openingId === 'standard') {
    return { chess }
  }

  const opening = getOpeningById(openingId)
  const firstLine = opening?.lines[0]
  if (!firstLine) {
    return { chess }
  }

  let lastMove: [Key, Key] | undefined
  for (const step of firstLine.moves) {
    const move = chess.move(step.san)
    if (move) {
      lastMove = [move.from as Key, move.to as Key]
    }
  }
  return { chess, lastMove }
}

export function formatMovePairs(history: string[]): MovePair[] {
  const pairs: MovePair[] = []
  for (let i = 0; i < history.length; i += 2) {
    pairs.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: history[i],
      black: history[i + 1],
    })
  }
  return pairs
}

export type CapturablePiece = Exclude<PieceSymbol, 'k'>

export interface CapturedMaterial {
  /** Black pieces captured by White, sorted Q -> R -> B -> N -> P */
  capturedByWhite: CapturablePiece[]
  /** White pieces captured by Black, sorted Q -> R -> B -> N -> P */
  capturedByBlack: CapturablePiece[]
  /** Net positive material advantage for White (0 if tied or behind) */
  whiteAdvantage: number
  /** Net positive material advantage for Black (0 if tied or behind) */
  blackAdvantage: number
}

const PIECE_VALUES: Record<CapturablePiece, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
}

const PIECE_ORDER: Record<CapturablePiece, number> = {
  q: 0,
  r: 1,
  b: 2,
  n: 3,
  p: 4,
}

export function getCapturedMaterial(history: string[]): CapturedMaterial {
  const replay = new Chess()
  const capturedByWhite: CapturablePiece[] = []
  const capturedByBlack: CapturablePiece[] = []

  for (const san of history) {
    const move = replay.move(san)
    if (move?.captured && move.captured !== 'k') {
      const piece = move.captured as CapturablePiece
      if (move.color === 'w') {
        capturedByWhite.push(piece)
      } else {
        capturedByBlack.push(piece)
      }
    }
  }

  capturedByWhite.sort((a, b) => PIECE_ORDER[a] - PIECE_ORDER[b])
  capturedByBlack.sort((a, b) => PIECE_ORDER[a] - PIECE_ORDER[b])

  const whiteScore = capturedByWhite.reduce((sum, p) => sum + PIECE_VALUES[p], 0)
  const blackScore = capturedByBlack.reduce((sum, p) => sum + PIECE_VALUES[p], 0)

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: Math.max(0, whiteScore - blackScore),
    blackAdvantage: Math.max(0, blackScore - whiteScore),
  }
}

export function buildPositionAtPly(
  history: string[],
  ply: number,
): { chess: Chess; lastMove?: [Key, Key] } {
  const chess = new Chess()
  const limit = Math.max(0, Math.min(ply, history.length))
  let lastMove: [Key, Key] | undefined
  for (let i = 0; i < limit; i += 1) {
    const move = chess.move(history[i])
    if (move) {
      lastMove = [move.from as Key, move.to as Key]
    }
  }
  return { chess, lastMove }
}

export function exportCleanPgn(
  chess: Chess,
  meta: { white: string; black: string; result?: string },
): string {
  const clone = new Chess()
  const history = chess.history()
  for (const san of history) {
    clone.move(san)
  }
  clone.setHeader('Event', 'Partida no ebaTutor')
  clone.setHeader('Site', 'ebaTutor')
  clone.setHeader('White', meta.white)
  clone.setHeader('Black', meta.black)
  clone.setHeader('Result', meta.result ?? '*')
  return clone.pgn()
}
