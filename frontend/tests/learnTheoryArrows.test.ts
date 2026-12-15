import { describe, expect, it } from 'vitest'
import { getOpeningById } from '../src/data/openings'
import { getDemoSupportShapes } from '../src/services/learnTheoryArrows'

describe('Theory support arrows generator', () => {
  const italian = getOpeningById('italian')!
  const italianL1 = italian.lines[0] // 1.e4 e5 2.Nf3 Nc6 3.Bc4

  it('draws central control arrows alongside the next-move preview on 1.e4', () => {
    const shapes = getDemoSupportShapes(italianL1, 1)
    expect(shapes).toContainEqual({ orig: 'e7', dest: 'e5', brush: 'demo' })
    expect(shapes).toContainEqual({ orig: 'e4', dest: 'd5', brush: 'blue' })
    expect(shapes).toContainEqual({ orig: 'e4', dest: 'f5', brush: 'blue' })
  })

  it('highlights direct attack targets in red and control squares in blue on 2.Nf3', () => {
    const shapes = getDemoSupportShapes(italianL1, 3)
    expect(shapes).toContainEqual({ orig: 'b8', dest: 'c6', brush: 'demo' })
    expect(shapes).toContainEqual({ orig: 'f3', dest: 'e5', brush: 'red' })
    expect(shapes).toContainEqual({ orig: 'f3', dest: 'd4', brush: 'blue' })
  })

  it('keeps tactical target arrows visible on the final move 3.Bc4 (f7 target + d5 control)', () => {
    const shapes = getDemoSupportShapes(italianL1, italianL1.moves.length)
    expect(shapes).toContainEqual({ orig: 'c4', dest: 'f7', brush: 'red' })
    expect(shapes).toContainEqual({ orig: 'c4', dest: 'd5', brush: 'blue' })
  })
})
