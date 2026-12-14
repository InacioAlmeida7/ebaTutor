import { describe, expect, it } from 'vitest'
import { getOpeningById } from '../src/data/openings'
import {
  completeLinePractice,
  createDefaultProgress,
  getEffectiveStreak,
  getOpeningDailyState,
  getTotalMasteredLines,
  isLineAccessibleToday,
  markDemoSeen,
  normalizeProgress,
} from '../src/services/progressService'

describe('Learn daily review & 0-error unlock logic', () => {
  const italian = getOpeningById('italian')!

  it('starts with only Line 1 unlocked and Line 1 recommended', () => {
    const progress = createDefaultProgress()
    const daily = getOpeningDailyState(progress, italian, '2026-12-14')

    expect(daily.unlockedLines.map((l) => l.id)).toEqual(['italian-l1'])
    expect(daily.lockedLines.map((l) => l.id)).toEqual(['italian-l2', 'italian-l3'])
    expect(daily.recommendedLineId).toBe('italian-l1')
    expect(isLineAccessibleToday(progress, italian, 'italian-l1', '2026-12-14')).toBe(true)
    expect(isLineAccessibleToday(progress, italian, 'italian-l2', '2026-12-14')).toBe(false)
  })

  it('does NOT unlock next line when completed with >= 1 error', () => {
    const progress = createDefaultProgress()
    const res = completeLinePractice(progress, italian, 'italian-l1', 1, '2026-12-14')

    expect(res.passed).toBe(false)
    expect(res.mustRepeat).toBe(true)
    expect(res.unlockedNewLineId).toBeNull()
    expect(res.nextProgress.openings.italian.unlockedCount).toBe(1)
    expect(res.nextProgress.openings.italian.errorsByLine['italian-l1']).toBe(1)
    expect(res.nextProgress.streakDays).toBe(0)
  })

  it('unlocks Line 2 immediately when Line 1 is completed with 0 errors', () => {
    const progress = createDefaultProgress()
    const res = completeLinePractice(progress, italian, 'italian-l1', 0, '2026-12-14')

    expect(res.passed).toBe(true)
    expect(res.mustRepeat).toBe(false)
    expect(res.unlockedNewLineId).toBe('italian-l2')
    expect(res.nextProgress.openings.italian.unlockedCount).toBe(2)
    expect(res.nextProgress.streakDays).toBe(1)
    expect(isLineAccessibleToday(res.nextProgress, italian, 'italian-l2', '2026-12-14')).toBe(true)
  })

  it('requires reviewing from Line 1 again on the next day before Line 2 is accessible', () => {
    let progress = createDefaultProgress()
    progress = completeLinePractice(progress, italian, 'italian-l1', 0, '2026-12-14').nextProgress
    progress = completeLinePractice(progress, italian, 'italian-l2', 0, '2026-12-14').nextProgress

    // Next day: unlockedCount is 3, but Line 1 is unreviewed today -> blocks Line 2 & 3
    const nextDay = '2026-12-15'
    const daily = getOpeningDailyState(progress, italian, nextDay)
    expect(daily.recommendedLineId).toBe('italian-l1')
    expect(daily.pendingReviewIds).toEqual(['italian-l1', 'italian-l2', 'italian-l3'])
    expect(isLineAccessibleToday(progress, italian, 'italian-l1', nextDay)).toBe(true)
    expect(isLineAccessibleToday(progress, italian, 'italian-l2', nextDay)).toBe(false)
    expect(isLineAccessibleToday(progress, italian, 'italian-l3', nextDay)).toBe(false)

    // Complete Line 1 on day 2 -> streak increments to 2 and Line 2 unlocks for today
    progress = completeLinePractice(progress, italian, 'italian-l1', 0, nextDay).nextProgress
    expect(progress.streakDays).toBe(2)
    expect(isLineAccessibleToday(progress, italian, 'italian-l2', nextDay)).toBe(true)
    expect(isLineAccessibleToday(progress, italian, 'italian-l3', nextDay)).toBe(false)
  })

  it('resets streak to 1 if user skips a day', () => {
    let progress = createDefaultProgress()
    progress = completeLinePractice(progress, italian, 'italian-l1', 0, '2026-12-10').nextProgress
    expect(progress.streakDays).toBe(1)

    progress = completeLinePractice(progress, italian, 'italian-l1', 0, '2026-12-12').nextProgress
    expect(progress.streakDays).toBe(1)
  })

  it('marks demo seen and normalizes malformed data safely', () => {
    const base = createDefaultProgress()
    const withDemo = markDemoSeen(base, 'italian', 'italian-l1')
    expect(withDemo.openings.italian.seenDemoLineIds).toContain('italian-l1')

    const recovered = normalizeProgress({ bad: true, openings: { italian: { unlockedCount: 99 } } })
    expect(recovered.openings.italian.unlockedCount).toBe(italian.lines.length)
    expect(recovered.enginePreferences.engineId).toBe('stockfish')
    expect(recovered.enginePreferences.rating).toBe(1350)
    expect(recovered.enginePreferences.maiaRating).toBe(1500)
    expect(recovered.enginePreferences.lc0ModelId).toBe('lc0-10-4238')
    expect(recovered.soundEnabled).toBe(true)
    expect(getTotalMasteredLines(recovered)).toEqual({ mastered: 0, total: 9 })

    const muted = normalizeProgress({
      soundEnabled: false,
      enginePreferences: { engineId: 'maia', maiaRating: 1700, lc0ModelId: 'tinygyal-8' },
    })
    expect(muted.soundEnabled).toBe(false)
    expect(muted.enginePreferences.engineId).toBe('maia')
    expect(muted.enginePreferences.maiaRating).toBe(1700)
    expect(muted.enginePreferences.lc0ModelId).toBe('tinygyal-8')
  })

  it('computes effective streak and recommends Line 1 after all today reviews finish', () => {
    let progress = createDefaultProgress()
    progress = completeLinePractice(progress, italian, 'italian-l1', 0, '2026-12-14').nextProgress

    expect(getEffectiveStreak(progress, '2026-12-14')).toBe(1)
    expect(getEffectiveStreak(progress, '2026-12-15')).toBe(1)
    expect(getEffectiveStreak(progress, '2026-12-16')).toBe(0)

    progress = completeLinePractice(progress, italian, 'italian-l2', 0, '2026-12-14').nextProgress
    progress = completeLinePractice(progress, italian, 'italian-l3', 0, '2026-12-14').nextProgress
    const daily = getOpeningDailyState(progress, italian, '2026-12-14')
    expect(daily.allUnlockedReviewedToday).toBe(true)
    expect(daily.recommendedLineId).toBe('italian-l1')
  })
})
