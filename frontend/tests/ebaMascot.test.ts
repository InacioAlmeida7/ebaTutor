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

describe('Eba mascot 3-tier personality & transparent assets', () => {
  it('progresses from goofy (0-1) to disappointed (2) to disturbed (>=3)', () => {
    expect(getEbaMood(0)).toBe('goofy')
    expect(getEbaMood(1)).toBe('goofy')
    expect(getEbaMood(2)).toBe('disappointed')
    expect(getEbaMood(3)).toBe('disturbed')
    expect(getEbaMood(5)).toBe('disturbed')
    expect(EBA_AVATAR_URL.goofy).toBe('/mascot/eba-happy.png')
    expect(EBA_AVATAR_URL.disappointed).toBe('/mascot/eba-disappointed.png')
    expect(EBA_AVATAR_URL.disturbed).toBe('/mascot/eba-disturbed.png')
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

  it('stays goofy on 1st error, turns disappointed on 2nd, disturbed on 3rd+, and recovers on correct', () => {
    const idleGoofy = getEbaPracticeMessage({
      errors: 0,
      lastEvent: 'idle',
      playerTurn: true,
      seed: 0,
    })
    expect(idleGoofy.mood).toBe('goofy')

    const firstError = getEbaPracticeMessage({
      errors: 1,
      lastEvent: 'wrong',
      playerTurn: true,
      seed: 0,
    })
    expect(firstError.mood).toBe('goofy')

    const secondError = getEbaPracticeMessage({
      errors: 2,
      lastEvent: 'wrong',
      playerTurn: true,
      seed: 0,
    })
    expect(secondError.mood).toBe('disappointed')
    expect(secondError.text).toBe('Você escorregou? Por favor, siga a minha aula.')

    const recovered = getEbaPracticeMessage({
      errors: 0,
      lastEvent: 'correct',
      playerTurn: true,
      seed: 0,
    })
    expect(recovered.mood).toBe('goofy')

    const threats = new Set<string>()
    for (let s = 0; s < 7; s += 1) {
      const serious = getEbaPracticeMessage({
        errors: 3,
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

  it('matches result tone across goofy (0-1), disappointed (2), and disturbed (3+)', () => {
    expect(
      getEbaResultMessage({ passed: true, errors: 0, unlockedNewLine: true }).mood,
    ).toBe('goofy')

    const oneErr = getEbaResultMessage({ passed: false, errors: 1, unlockedNewLine: false })
    expect(oneErr.mood).toBe('goofy')

    const mild = getEbaResultMessage({ passed: false, errors: 2, unlockedNewLine: false })
    expect(mild.mood).toBe('disappointed')
    expect(mild.text).toContain('Você escorregou?')

    const badResult = getEbaResultMessage({ passed: false, errors: 3, unlockedNewLine: false })
    expect(badResult.mood).toBe('disturbed')
    expect(badResult.text).toContain('3 erros')
  })
})
