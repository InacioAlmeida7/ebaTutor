import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { getOpeningById, OPENINGS } from '../src/data/openings'

describe('Openings definitions', () => {
  it('contains Italiana, Escocesa, and Caro-Kann with expected colors', () => {
    expect(OPENINGS.map((o) => o.id)).toEqual(['italian', 'scotch', 'caro-kann'])
    expect(getOpeningById('italian')?.playerColor).toBe('white')
    expect(getOpeningById('scotch')?.playerColor).toBe('white')
    expect(getOpeningById('caro-kann')?.playerColor).toBe('black')
  })

  it('has unique line ids and every SAN move is legal from startpos', () => {
    const seenLineIds = new Set<string>()
    for (const opening of OPENINGS) {
      expect(opening.lines.length).toBeGreaterThanOrEqual(3)
      for (const line of opening.lines) {
        expect(seenLineIds.has(line.id)).toBe(false)
        seenLineIds.add(line.id)
        expect(line.moves.length).toBeGreaterThan(0)

        const chess = new Chess()
        for (const step of line.moves) {
          expect(step.comment.trim().length).toBeGreaterThan(10)
          const move = chess.move(step.san)
          expect(move).not.toBeNull()
        }
      }
    }
  })

  it('matches the agreed Line 1 sequences', () => {
    expect(getOpeningById('italian')?.lines[0].moves.map((m) => m.san)).toEqual([
      'e4',
      'e5',
      'Nf3',
      'Nc6',
      'Bc4',
    ])
    expect(getOpeningById('scotch')?.lines[0].moves.map((m) => m.san)).toEqual([
      'e4',
      'e5',
      'Nf3',
      'Nc6',
      'd4',
    ])
    expect(getOpeningById('caro-kann')?.lines[0].moves.map((m) => m.san)).toEqual([
      'e4',
      'c6',
      'd4',
      'd5',
    ])
  })
})
