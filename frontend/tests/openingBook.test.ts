import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import {
  findBookMove,
  getOpeningBookEntryCount,
  normalizeBookFen,
} from '../src/data/openingBook'

describe('Opening book move detection', () => {
  it('loads curated opening lines and ECO theory entries cleanly', () => {
    expect(getOpeningBookEntryCount()).toBeGreaterThan(150)

    const chess = new Chess()
    const e4Book = findBookMove(chess.fen(), 'e2e4')
    expect(e4Book).not.toBeNull()

    chess.move('e4')
    expect(findBookMove(chess.fen(), 'e7e5')).not.toBeNull()
    expect(findBookMove(chess.fen(), 'c7c5')?.openingName).toContain('Siciliana')
    expect(findBookMove(chess.fen(), 'c7c6')?.openingName).toContain('Caro-Kann')
  })

  it('recognizes Italian Game and Gambit book moves and rejects random off-book moves', () => {
    const startFen = new Chess().fen()
    expect(findBookMove(startFen, 'f2f3')).toBeNull()
    expect(findBookMove(startFen, 'a2a4')).toBeNull()

    const c = new Chess()
    c.move('e4')
    c.move('e5')
    c.move('Nf3')
    c.move('Nc6')
    const italianHit = findBookMove(c.fen(), 'f1c4')
    expect(italianHit?.openingName).toContain('Italiana')

    c.move('Bc4')
    c.move('Bc5')
    expect(findBookMove(c.fen(), 'b2b4')?.openingName).toContain('Evans')
  })

  it('normalizes FEN halfmove/fullmove clocks so transpositions still match', () => {
    const a = normalizeBookFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1')
    const b = normalizeBookFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 4 10')
    expect(a).toBe(b)
  })
})
