import { describe, expect, it } from 'vitest'
import {
  buildGoCommand,
  buildStrengthCommands,
  clampRating,
  ENGINE_MIN_THINK_MS,
  getRemainingEngineDelayMs,
  getStrengthDescription,
  parseBestMove,
  parseUciInfoLine,
} from '../src/engine/stockfishConfig'

describe('Stockfish UCI config & response parsing', () => {
  it('clamps rating between 800 and 3000', () => {
    expect(clampRating(400)).toBe(800)
    expect(clampRating(3500)).toBe(3000)
    expect(clampRating(Number.NaN)).toBe(1350)
    expect(clampRating(1524.6)).toBe(1525)
  })

  it('uses Skill Level below 1320 and UCI_LimitStrength at >= 1320', () => {
    const beginner = buildStrengthCommands(900)
    expect(beginner).toContain('setoption name UCI_LimitStrength value false')
    expect(beginner).toContain('setoption name Skill Level value 0')

    const elo = buildStrengthCommands(1600)
    expect(elo).toContain('setoption name UCI_LimitStrength value true')
    expect(elo).toContain('setoption name UCI_Elo value 1600')
    expect(getStrengthDescription(1600)).toBe('UCI Elo 1600')
  })

  it('keeps browser movetime responsive across ratings', () => {
    expect(buildGoCommand(900)).toBe('go depth 3 movetime 250')
    expect(buildGoCommand(1500)).toBe('go movetime 350')
    expect(buildGoCommand(2000)).toBe('go movetime 550')
    expect(buildGoCommand(2600)).toBe('go movetime 800')
  })

  it('parses bestmove UCI lines cleanly', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toBe('e2e4')
    expect(parseBestMove('bestmove e7e8q')).toBe('e7e8q')
    expect(parseBestMove('bestmove (none)')).toBeNull()
    expect(parseBestMove('info depth 10 score cp 24')).toBeNull()
  })

  it('enforces a minimum 1.3s delay before engine replies', () => {
    expect(ENGINE_MIN_THINK_MS).toBe(1300)
    expect(getRemainingEngineDelayMs(5)).toBe(1295)
    expect(getRemainingEngineDelayMs(500)).toBe(800)
    expect(getRemainingEngineDelayMs(1300)).toBe(0)
    expect(getRemainingEngineDelayMs(2000)).toBe(0)
    expect(getRemainingEngineDelayMs(-50)).toBe(1300)
  })

  it('parses UCI info lines with MultiPV, cp/mate scores, and PV moves while ignoring bounds', () => {
    const pvLine = parseUciInfoLine(
      'info depth 12 seldepth 16 multipv 2 score cp -45 nodes 1000 pv d2d4 d7d5 c2c4',
    )
    expect(pvLine).toEqual({
      multipv: 2,
      depth: 12,
      scoreCp: -45,
      mateIn: null,
      pv: ['d2d4', 'd7d5', 'c2c4'],
    })

    const mateLine = parseUciInfoLine('info depth 9 score mate 3 pv d1h5 g7g6 h5e5')
    expect(mateLine).toEqual({
      multipv: 1,
      depth: 9,
      scoreCp: null,
      mateIn: 3,
      pv: ['d1h5', 'g7g6', 'h5e5'],
    })

    expect(parseUciInfoLine('info depth 10 score cp 20 upperbound pv e2e4')).toBeNull()
    expect(parseUciInfoLine('info depth 10 score cp 20 lowerbound pv e2e4')).toBeNull()
    expect(parseUciInfoLine('info depth 10 score cp 20')).toBeNull()
  })
})
