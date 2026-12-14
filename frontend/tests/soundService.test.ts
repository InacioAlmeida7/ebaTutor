import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import {
  classifyMoveSound,
  isSoundEnabled,
  setSoundEnabled,
} from '../src/services/soundService'

describe('Chess sound classification & toggle', () => {
  it('classifies regular moves, captures, castles, checks, and checkmate accurately', () => {
    const chess = new Chess()
    const m1 = chess.move('e4')!
    expect(classifyMoveSound(m1, chess.isCheckmate(), chess.inCheck())).toBe('move')

    chess.move('e5')
    chess.move('Nf3')
    chess.move('Nc6')
    chess.move('Bb5')
    chess.move('a6')
    const capture = chess.move('Bxc6')!
    expect(classifyMoveSound(capture, chess.isCheckmate(), chess.inCheck())).toBe('capture')
  })

  it('classifies kingside and queenside castling as castle', () => {
    const kCastleBoard = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')
    const oo = kCastleBoard.move('O-O')!
    expect(classifyMoveSound(oo, kCastleBoard.isCheckmate(), kCastleBoard.inCheck())).toBe('castle')

    const ooo = kCastleBoard.move('O-O-O')!
    expect(classifyMoveSound(ooo, kCastleBoard.isCheckmate(), kCastleBoard.inCheck())).toBe(
      'castle',
    )
  })

  it('prioritizes check and checkmate over capture or castling', () => {
    const checkBoard = new Chess('4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1')
    const qCheck = checkBoard.move('Qe7+')!
    expect(classifyMoveSound(qCheck, checkBoard.isCheckmate(), checkBoard.inCheck())).toBe('check')

    const mateBoard = new Chess('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4')
    const mateMove = mateBoard.move('Qxf7#')!
    expect(classifyMoveSound(mateMove, mateBoard.isCheckmate(), mateBoard.inCheck())).toBe(
      'checkmate',
    )
  })

  it('toggles global sound state cleanly', () => {
    setSoundEnabled(false)
    expect(isSoundEnabled()).toBe(false)
    setSoundEnabled(true)
    expect(isSoundEnabled()).toBe(true)
  })
})
