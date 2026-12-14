import { describe, expect, it } from 'vitest'
import {
  EBA_AVATAR_URL,
  detectGoofyPieceName,
  getEbaMood,
  getEbaMoveExplanation,
  getEbaPracticeMessage,
  getEbaResultMessage,
  toEbaGoofyText,
} from '../src/services/ebaMascot'

describe('Eba mascot personality & speech', () => {
  it('switches mood to disturbed starting from 2 errors', () => {
    expect(getEbaMood(0)).toBe('goofy')
    expect(getEbaMood(1)).toBe('goofy')
    expect(getEbaMood(2)).toBe('disturbed')
    expect(getEbaMood(5)).toBe('disturbed')
    expect(EBA_AVATAR_URL.goofy).toBe('/mascot/eba-happy.jpg')
    expect(EBA_AVATAR_URL.disturbed).toBe('/mascot/eba-disturbed.jpg')
  })

  it('translates chess terms into silly dog-speak without breaking square names', () => {
    const out = toEbaGoofyText(
      'O peão de e4 abre caminho para o cavalo em f3 e para a dama e o bispo.',
    )
    expect(out).toContain('piao')
    expect(out).toContain('ponei')
    expect(out).toContain('ralinha')
    expect(out).toContain('bispinho')
    expect(out).toContain('e4')
    expect(out).toContain('f3')

    expect(detectGoofyPieceName('e4')).toBe('piao')
    expect(detectGoofyPieceName('Nf3')).toBe('ponei')
    expect(detectGoofyPieceName('Bc4')).toBe('bispinho')
    expect(detectGoofyPieceName('Qh4')).toBe('ralinha')
    expect(detectGoofyPieceName('O-O')).toBe('roqui')
  })

  it('cycles goofy explanation variations explaining why a move is best', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 6; i += 1) {
      const text = getEbaMoveExplanation({
        san: 'Nf3',
        comment: 'Ataca o peão de e5 e prepara o roque curto.',
        plyIndex: 2,
        lineId: 'italian-l1',
        variationOffset: i,
      })
      expect(text).toContain('ponei')
      seen.add(text)
    }
    expect(seen.size).toBe(6)
  })

  it('keeps goofy tone on 0–1 errors and switches to serious threats on >= 2 errors', () => {
    const oneError = getEbaPracticeMessage({
      errors: 1,
      lastEvent: 'wrong',
      playerTurn: true,
      seed: 0,
    })
    expect(oneError.mood).toBe('goofy')
    expect(oneError.text.toLowerCase()).toMatch(/au au|hihi|ponei|setinha/)

    const threats = new Set<string>()
    for (let s = 0; s < 7; s += 1) {
      const serious = getEbaPracticeMessage({
        errors: 2,
        lastEvent: 'wrong',
        playerTurn: true,
        seed: s,
      })
      expect(serious.mood).toBe('disturbed')
      expect(serious.text.toLowerCase()).not.toMatch(/piao|ponei|ralinha|au au|hihi/)
      threats.add(serious.text)
    }
    expect(threats.size).toBe(7)
  })

  it('matches result tone to error count', () => {
    expect(
      getEbaResultMessage({ passed: true, errors: 0, unlockedNewLine: true }).mood,
    ).toBe('goofy')
    expect(
      getEbaResultMessage({ passed: false, errors: 1, unlockedNewLine: false }).mood,
    ).toBe('goofy')
    const badResult = getEbaResultMessage({ passed: false, errors: 3, unlockedNewLine: false })
    expect(badResult.mood).toBe('disturbed')
    expect(badResult.text).toContain('3 erros')
  })
})
