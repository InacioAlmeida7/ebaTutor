import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import {
  decodePolicyOutput,
  encodeFenHistory,
  flipRank,
  flipUci,
} from '../src/engine/neural/encoding'
import {
  getLc0Model,
  getMaiaModel,
  LC0_MODELS,
  MAIA_MODELS,
} from '../src/engine/neural/models'
import { POLICY_INDEX, POLICY_INDEX_MAP } from '../src/engine/neural/policyIndex'

describe('Maia & Lc0 neural engine encoding, decoding, and catalog', () => {
  it('provides 9 Maia ratings (1100-1900) and 3 Lc0 models', () => {
    expect(MAIA_MODELS).toHaveLength(9)
    expect(MAIA_MODELS.every((m) => m.hostedOnSite && m.url.startsWith('/models/maia-'))).toBe(true)
    expect(getMaiaModel(1500).id).toBe('maia-1500')
    expect(getMaiaModel(900).id).toBe('maia-1100')
    expect(getMaiaModel(2200).id).toBe('maia-1900')

    expect(LC0_MODELS.map((m) => m.id)).toEqual(['tinygyal-8', 'lc0-10-4238', 't1-256x10'])
    expect(getLc0Model('tinygyal-8').sizeBytes).toBe(1_229_348)
    expect(getLc0Model('unknown').id).toBe('lc0-10-4238')
  })

  it('has complete 1858-entry Lc0 policy index mapping', () => {
    expect(POLICY_INDEX).toHaveLength(1858)
    expect(POLICY_INDEX_MAP.size).toBe(1858)
    expect(POLICY_INDEX_MAP.has('e2e4')).toBe(true)
    expect(POLICY_INDEX_MAP.has('g1f3')).toBe(true)
    expect(POLICY_INDEX_MAP.has('e7e8q')).toBe(true)
    expect(POLICY_INDEX_MAP.has('e7e8')).toBe(true)
  })

  it('flips ranks and UCI strings vertically for Black perspective', () => {
    expect(flipRank('e7')).toBe('e2')
    expect(flipRank('c6')).toBe('c3')
    expect(flipUci('e7e5')).toBe('e2e4')
    expect(flipUci('a2a1q')).toBe('a7a8q')
  })

  it('encodes FEN history into [1, 112, 8, 8] float32 planes accurately', () => {
    const startFen = new Chess().fen()
    const planesWhite = encodeFenHistory([startFen])
    expect(planesWhite).toHaveLength(112 * 64)
    // Plane 111 is all ones
    expect(planesWhite[111 * 64]).toBe(1)
    expect(planesWhite[111 * 64 + 63]).toBe(1)
    // Plane 108 is 0.0 for White
    expect(planesWhite[108 * 64]).toBe(0)
    // White castling planes 104 & 105 are 1.0
    expect(planesWhite[104 * 64]).toBe(1)
    expect(planesWhite[105 * 64]).toBe(1)
    // White pawn on e2 (rank=1, file=4 -> square 12) in plane 0
    expect(planesWhite[1 * 8 + 4]).toBe(1)

    // After 1.e4, Black is to move
    const afterE4 = new Chess()
    afterE4.move('e4')
    const planesBlack = encodeFenHistory([startFen, afterE4.fen()])
    expect(planesBlack[108 * 64]).toBe(1)
    // Black pawn on e7 (rank=6 flipped -> 1, file=4 -> square 12) in plane 0 ("us")
    expect(planesBlack[1 * 8 + 4]).toBe(1)

    // Repetition plane (plane 12) triggers when same position appears twice
    const planesRep = encodeFenHistory([startFen, afterE4.fen(), startFen])
    expect(planesRep[12 * 64]).toBe(1)
  })

  it('decodes highest-logit legal move for White, Black, and knight promotion fallback', () => {
    const logits = new Float32Array(1858).fill(-10)
    const e2e4Idx = POLICY_INDEX_MAP.get('e2e4')!
    logits[e2e4Idx] = 5.5

    const whiteRes = decodePolicyOutput(logits, ['d2d4', 'e2e4', 'g1f3'], false, 0)
    expect(whiteRes.move).toBe('e2e4')

    // For Black, e7e5 flips to e2e4 in canonical policy space
    const blackRes = decodePolicyOutput(logits, ['c7c5', 'e7e5'], true, 0)
    expect(blackRes.move).toBe('e7e5')

    // Knight promotion uses normal move index without 'n'
    const promoLogits = new Float32Array(1858).fill(-10)
    const knightIdx = POLICY_INDEX_MAP.get('e7e8')!
    promoLogits[knightIdx] = 9.0
    const promoRes = decodePolicyOutput(promoLogits, ['e7e8q', 'e7e8n'], false, 0)
    expect(promoRes.move).toBe('e7e8n')
  })
})
