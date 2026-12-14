import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import {
  applyUciMove,
  buildPositionAtPly,
  createGameFromOpening,
  exportCleanPgn,
  formatMovePairs,
  getCapturedMaterial,
  getGameStatus,
  getLegalDests,
  isPromotionMove,
} from '../src/services/chessHelpers'

describe('Chess game helpers', () => {
  it('computes legal dests from startpos', () => {
    const chess = new Chess()
    const dests = getLegalDests(chess)
    expect(dests.get('e2')).toEqual(['e3', 'e4'])
    expect(dests.get('g1')).toEqual(['f3', 'h3'])
    expect(dests.has('e1')).toBe(false)
  })

  it('detects pawn promotion accurately', () => {
    const chess = new Chess('8/4P3/8/8/8/8/8/4K2k w - - 0 1')
    expect(isPromotionMove(chess, 'e7', 'e8')).toBe(true)
    expect(isPromotionMove(chess, 'e1', 'e2')).toBe(false)
  })

  it('applies valid UCI moves including promotion and rejects invalid ones', () => {
    const chess = new Chess('8/4P3/8/8/8/8/8/4K2k w - - 0 1')
    const promo = applyUciMove(chess, 'e7e8q')
    expect(promo).toEqual({ from: 'e7', to: 'e8', san: 'e8=Q', captured: undefined, flags: 'np' })
    expect(applyUciMove(chess, 'a1a8')).toBeNull()
  })

  it('creates initial position from an opening line or standard startpos', () => {
    const standard = createGameFromOpening('standard')
    expect(standard.chess.history()).toEqual([])
    expect(standard.lastMove).toBeUndefined()

    const { chess, lastMove } = createGameFromOpening('italian')
    expect(chess.history()).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'])
    expect(lastMove).toEqual(['f1', 'c4'])
  })

  it('reports checkmate, stalemate, insufficient material, and resignation in pt-BR', () => {
    const mate = new Chess('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')
    expect(getGameStatus(mate)).toEqual({
      isOver: true,
      winner: 'black',
      reasonLabel: 'Xeque-mate — Pretas vencem',
      resultTag: '0-1',
    })

    const stalemate = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
    expect(getGameStatus(stalemate)).toEqual({
      isOver: true,
      winner: 'draw',
      reasonLabel: 'Empate por afogamento',
      resultTag: '1/2-1/2',
    })

    const insufficient = new Chess('8/8/8/8/8/4K3/8/4k3 w - - 0 1')
    expect(getGameStatus(insufficient).reasonLabel).toBe('Empate por material insuficiente')

    const resigned = getGameStatus(new Chess(), 'white')
    expect(resigned.resultTag).toBe('0-1')
    expect(resigned.reasonLabel).toContain('Brancas desistiram')
  })

  it('formats move pairs and exports PGN with metadata', () => {
    expect(formatMovePairs(['e4', 'e5', 'Nf3'])).toEqual([
      { moveNumber: 1, white: 'e4', black: 'e5' },
      { moveNumber: 2, white: 'Nf3', black: undefined },
    ])

    const { chess } = createGameFromOpening('caro-kann')
    const pgn = exportCleanPgn(chess, { white: 'Você', black: 'Stockfish 19 (1350)', result: '*' })
    expect(pgn).toContain('[Site "ebaTutor"]')
    expect(pgn).toContain('1. e4 c6 2. d4 d5')
  })

  it('computes captured pieces sorted by value and net material advantage', () => {
    const history = ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qxd2+', 'Qxd2']
    const mat = getCapturedMaterial(history)
    expect(mat.capturedByWhite).toEqual(['q', 'p'])
    expect(mat.capturedByBlack).toEqual(['p', 'p'])
    expect(mat.whiteAdvantage).toBe(8)
    expect(mat.blackAdvantage).toBe(0)
  })

  it('reconstructs board position at any historical ply cleanly', () => {
    const history = ['e4', 'e5', 'Nf3', 'Nc6']
    const ply0 = buildPositionAtPly(history, 0)
    expect(ply0.chess.history()).toEqual([])
    expect(ply0.lastMove).toBeUndefined()

    const ply2 = buildPositionAtPly(history, 2)
    expect(ply2.chess.history()).toEqual(['e4', 'e5'])
    expect(ply2.lastMove).toEqual(['e7', 'e5'])
  })
})
