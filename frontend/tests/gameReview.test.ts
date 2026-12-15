import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import {
  cpToWhiteWinProb,
  formatEvalLabel,
  wdlToWhiteEval,
  type EngineEval,
} from '../src/engine/evalTypes'
import { parseUciInfoScore } from '../src/engine/stockfishConfig'
import { LEARN_REPLY_DELAY_MS } from '../src/services/chessHelpers'
import {
  classifyReviewedMove,
  summarizePlayerReview,
  uciToSan,
  type ReviewedPly,
} from '../src/services/gameReview'

function makeEval(scoreCp: number, bestMove: string | null = 'e2e4'): EngineEval {
  return {
    scoreCp,
    mateIn: null,
    whiteWinProb: cpToWhiteWinProb(scoreCp),
    bestMove,
  }
}

describe('Engine evaluation parsing & normalization', () => {
  it('parses UCI score cp and score mate lines cleanly', () => {
    expect(parseUciInfoScore('info depth 10 seldepth 12 score cp 42 nodes 1234')).toEqual({
      scoreCp: 42,
      mateIn: null,
    })
    expect(parseUciInfoScore('info depth 12 score cp -185 pv e7e5')).toEqual({
      scoreCp: -185,
      mateIn: null,
    })
    expect(parseUciInfoScore('info depth 14 score mate 3 pv d1h5')).toEqual({
      scoreCp: null,
      mateIn: 3,
    })
    expect(parseUciInfoScore('info depth 14 score mate -2 pv e1g1')).toEqual({
      scoreCp: null,
      mateIn: -2,
    })
    expect(parseUciInfoScore('info depth 12 score cp 150 lowerbound nodes 400')).toBeNull()
    expect(parseUciInfoScore('info depth 12 score cp -90 upperbound nodes 400')).toBeNull()
    expect(parseUciInfoScore('info string NNUE evaluation used')).toBeNull()
    expect(parseUciInfoScore('bestmove e2e4')).toBeNull()
  })

  it('normalizes neural WDL logits/probabilities and scalar values to White perspective', () => {
    const whiteWin = wdlToWhiteEval({ wdl: [0.8, 0.15, 0.05] }, false)
    expect(whiteWin.scoreCp).toBeGreaterThan(100)
    expect(whiteWin.whiteWinProb).toBeCloseTo(0.875, 2)

    // Same WDL from Black to move means Black is winning, so White cp is negative
    const blackWin = wdlToWhiteEval({ wdl: [0.8, 0.15, 0.05] }, true)
    expect(blackWin.scoreCp).toBeLessThan(-100)
    expect(blackWin.whiteWinProb).toBeCloseTo(0.125, 2)

    // Unnormalized logits trigger softmax
    const logitsEval = wdlToWhiteEval({ wdl: [4.0, 1.0, 0.0] }, false)
    expect(logitsEval.scoreCp).toBeGreaterThan(100)

    // Scalar value head fallback
    const scalarBlackAdvantage = wdlToWhiteEval({ value: 0.6 }, true)
    expect(scalarBlackAdvantage.scoreCp).toBeLessThan(0)
    expect(scalarBlackAdvantage.whiteWinProb).toBeCloseTo(0.2, 2)
  })

  it('formats evaluation bar labels concisely', () => {
    expect(formatEvalLabel(null)).toBe('0.0')
    expect(formatEvalLabel(makeEval(2))).toBe('0.0')
    expect(formatEvalLabel(makeEval(45))).toBe('+0.5')
    expect(formatEvalLabel(makeEval(-214))).toBe('-2.1')
    expect(
      formatEvalLabel({ scoreCp: null, mateIn: 3, whiteWinProb: 1, bestMove: 'd1h5' }),
    ).toBe('M3')
    expect(
      formatEvalLabel({ scoreCp: null, mateIn: -2, whiteWinProb: 0, bestMove: 'd8h4' }),
    ).toBe('-M2')
    expect(
      formatEvalLabel({ scoreCp: null, mateIn: 0, whiteWinProb: 1, bestMove: null }),
    ).toBe('#')
  })
})

describe('Post-game move review classification', () => {
  it('assigns all 6 exact Portuguese review categories based on centipawn loss', () => {
    const start = makeEval(30, 'e2e4')

    expect(
      classifyReviewedMove({
        playedUci: 'e2e4',
        bestMoveUci: 'e2e4',
        evalBefore: start,
        evalAfter: makeEval(-20), // even if horizon shifted slightly, engine top move stays best
        mover: 'white',
      }).label,
    ).toBe('Melhor lance')

    expect(
      classifyReviewedMove({
        playedUci: 'd2d4',
        bestMoveUci: 'e2e4',
        evalBefore: start,
        evalAfter: makeEval(22), // cpLoss 8
        mover: 'white',
      }).label,
    ).toBe('Melhor lance')

    expect(
      classifyReviewedMove({
        playedUci: 'c2c4',
        bestMoveUci: 'e2e4',
        evalBefore: start,
        evalAfter: makeEval(10), // cpLoss 20
        mover: 'white',
      }).label,
    ).toBe('Excelente lance')

    expect(
      classifyReviewedMove({
        playedUci: 'g1f3',
        bestMoveUci: 'e2e4',
        evalBefore: start,
        evalAfter: makeEval(-15), // cpLoss 45
        mover: 'white',
      }).label,
    ).toBe('Lance bom')

    expect(
      classifyReviewedMove({
        playedUci: 'b1c3',
        bestMoveUci: 'e2e4',
        evalBefore: start,
        evalAfter: makeEval(-55), // cpLoss 85
        mover: 'white',
      }).label,
    ).toBe('Fede nem cheira')

    expect(
      classifyReviewedMove({
        playedUci: 'f2f3',
        bestMoveUci: 'e2e4',
        evalBefore: start,
        evalAfter: makeEval(-130), // cpLoss 160
        mover: 'white',
      }).label,
    ).toBe('Deu molin')

    expect(
      classifyReviewedMove({
        playedUci: 'g2g4',
        bestMoveUci: 'e2e4',
        evalBefore: start,
        evalAfter: makeEval(-250), // cpLoss 280
        mover: 'white',
      }).label,
    ).toBe('Cagou no pau')

    // Hanging a piece even when already far behind (-900 -> -1400) still flags Cagou no pau
    expect(
      classifyReviewedMove({
        playedUci: 'd1h5',
        bestMoveUci: 'g1f3',
        evalBefore: makeEval(-900, 'g1f3'),
        evalAfter: makeEval(-1400),
        mover: 'white',
      }).label,
    ).toBe('Cagou no pau')

    // Walking into forced mate flags Cagou no pau
    expect(
      classifyReviewedMove({
        playedUci: 'g2g4',
        bestMoveUci: 'e2e4',
        evalBefore: makeEval(-40, 'e2e4'),
        evalAfter: { scoreCp: null, mateIn: -1, whiteWinProb: 0, bestMove: 'd8h4' },
        mover: 'white',
      }).label,
    ).toBe('Cagou no pau')
  })

  it('evaluates Black moves with inverted centipawn sign and treats checkmate as Melhor lance', () => {
    // Eval was -50 (Black ahead by 50), after Black blundered it is +280 (White ahead by 280) -> cpLoss = 330
    const blackBlunder = classifyReviewedMove({
      playedUci: 'f7f6',
      bestMoveUci: 'e7e5',
      evalBefore: makeEval(-50, 'e7e5'),
      evalAfter: makeEval(280),
      mover: 'black',
    })
    expect(blackBlunder.classification).toBe('blunder')
    expect(blackBlunder.label).toBe('Cagou no pau')

    const mateMove = classifyReviewedMove({
      playedUci: 'd8h4',
      bestMoveUci: 'g8f6',
      evalBefore: makeEval(100),
      evalAfter: { scoreCp: null, mateIn: 0, whiteWinProb: 0, bestMove: null },
      mover: 'black',
      isCheckmate: true,
    })
    expect(mateMove.label).toBe('Melhor lance')
  })

  it('converts UCI moves to SAN and aggregates summary counts for player moves only', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    expect(uciToSan(startFen, 'g1f3')).toBe('Nf3')
    expect(uciToSan(startFen, 'invalid')).toBeNull()

    const dummyEval = makeEval(0)
    const plies: ReviewedPly[] = [
      {
        ply: 1,
        san: 'e4',
        uci: 'e2e4',
        mover: 'white',
        classification: 'best',
        label: 'Melhor lance',
        cpLoss: 0,
        evalBefore: dummyEval,
        evalAfter: dummyEval,
        bestMoveUci: 'e2e4',
        bestMoveSan: 'e4',
      },
      {
        ply: 2,
        san: 'e5',
        uci: 'e7e5',
        mover: 'black',
        classification: 'blunder',
        label: 'Cagou no pau',
        cpLoss: 400,
        evalBefore: dummyEval,
        evalAfter: dummyEval,
        bestMoveUci: 'c7c5',
        bestMoveSan: 'c5',
      },
      {
        ply: 3,
        san: 'Qh5',
        uci: 'd1h5',
        mover: 'white',
        classification: 'meh',
        label: 'Fede nem cheira',
        cpLoss: 110,
        evalBefore: dummyEval,
        evalAfter: dummyEval,
        bestMoveUci: 'g1f3',
        bestMoveSan: 'Nf3',
      },
    ]

    const whiteSummary = summarizePlayerReview(plies, 'white')
    expect(whiteSummary.totalMoves).toBe(2)
    expect(whiteSummary.counts.book).toBe(0)
    expect(whiteSummary.counts.best).toBe(1)
    expect(whiteSummary.counts.meh).toBe(1)
    expect(whiteSummary.counts.blunder).toBe(0)
  })

  it('classifies opening book moves as Jogada de livro and enforces >= 700ms Learn reply delay', () => {
    const startFen = new Chess().fen()
    const res = classifyReviewedMove({
      playedUci: 'e2e4',
      bestMoveUci: 'd2d4',
      evalBefore: makeEval(20, 'd2d4'),
      evalAfter: makeEval(20),
      mover: 'white',
      fenBefore: startFen,
    })
    expect(res.classification).toBe('book')
    expect(res.label).toBe('Jogada de livro')
    expect(res.bookName).toBeTruthy()
    expect(LEARN_REPLY_DELAY_MS).toBeGreaterThanOrEqual(700)
  })
})
