import { Chess, type PieceSymbol, type Square } from 'chess.js'
import type { Key } from 'chessground/types'
import { getOpeningById } from '../data/openings'
import type { PlayerColor } from '../data/openings/types'

export type PromotionPiece = Exclude<PieceSymbol, 'p' | 'k'>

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
