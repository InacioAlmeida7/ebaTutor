import { OPENINGS } from '../data/openings'
import type { OpeningDefinition, OpeningLine } from '../data/openings/types'
import type { EngineKind, Lc0ModelId } from '../engine/neural/models'

export const PROGRESS_STORAGE_KEY = 'ebatutor_progress_v1'

export interface OpeningProgress {
  unlockedCount: number
  masteredLineIds: string[]
  reviewedTodayByDate: Record<string, string[]>
  errorsByLine: Record<string, number>
  seenDemoLineIds: string[]
}

export interface EnginePreferences {
  engineId: EngineKind
  rating: number
  maiaRating: number
  lc0ModelId: Lc0ModelId
  color: 'white' | 'black' | 'random'
  openingId: string
}

export interface UserProgress {
  version: 1
  streakDays: number
  lastPracticeDate: string | null
  soundEnabled: boolean
  openings: Record<string, OpeningProgress>
  enginePreferences: EnginePreferences
}

export interface OpeningDailyState {
  unlockedLines: OpeningLine[]
  lockedLines: OpeningLine[]
  reviewedTodayIds: string[]
  pendingReviewIds: string[]
  recommendedLineId: string
  allUnlockedReviewedToday: boolean
  allLinesMastered: boolean
}

export interface CompleteLineResult {
  nextProgress: UserProgress
  passed: boolean
  mustRepeat: boolean
  unlockedNewLineId: string | null
}

export function getLocalDateIso(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number)
  const [y2, m2, d2] = toIso.split('-').map(Number)
  const utc1 = Date.UTC(y1, m1 - 1, d1)
  const utc2 = Date.UTC(y2, m2 - 1, d2)
  return Math.round((utc2 - utc1) / 86_400_000)
}

export function createDefaultOpeningProgress(): OpeningProgress {
  return {
    unlockedCount: 1,
    masteredLineIds: [],
    reviewedTodayByDate: {},
    errorsByLine: {},
    seenDemoLineIds: [],
  }
}

export function createDefaultProgress(): UserProgress {
  const openings: Record<string, OpeningProgress> = {}
  for (const opening of OPENINGS) {
    openings[opening.id] = createDefaultOpeningProgress()
  }
  return {
    version: 1,
    streakDays: 0,
    lastPracticeDate: null,
    soundEnabled: true,
    openings,
    enginePreferences: {
      engineId: 'stockfish',
      rating: 1350,
      maiaRating: 1500,
      lc0ModelId: 'lc0-10-4238',
      color: 'white',
      openingId: 'standard',
    },
  }
}

export function normalizeProgress(raw: unknown): UserProgress {
  const fallback = createDefaultProgress()
  if (!raw || typeof raw !== 'object') {
    return fallback
  }
  const obj = raw as Partial<UserProgress>
  const normalizedOpenings: Record<string, OpeningProgress> = {}

  for (const opening of OPENINGS) {
    const incoming = obj.openings?.[opening.id]
    if (!incoming || typeof incoming !== 'object') {
      normalizedOpenings[opening.id] = createDefaultOpeningProgress()
      continue
    }
    const maxLines = opening.lines.length
    const unlockedCount =
      typeof incoming.unlockedCount === 'number' && incoming.unlockedCount >= 1
        ? Math.min(maxLines, Math.floor(incoming.unlockedCount))
        : 1

    normalizedOpenings[opening.id] = {
      unlockedCount,
      masteredLineIds: Array.isArray(incoming.masteredLineIds)
        ? incoming.masteredLineIds.filter((id): id is string => typeof id === 'string')
        : [],
      reviewedTodayByDate:
        incoming.reviewedTodayByDate && typeof incoming.reviewedTodayByDate === 'object'
          ? incoming.reviewedTodayByDate
          : {},
      errorsByLine:
        incoming.errorsByLine && typeof incoming.errorsByLine === 'object'
          ? incoming.errorsByLine
          : {},
      seenDemoLineIds: Array.isArray(incoming.seenDemoLineIds)
        ? incoming.seenDemoLineIds.filter((id): id is string => typeof id === 'string')
        : [],
    }
  }

  const prefs = obj.enginePreferences
  const engineId: EngineKind =
    prefs && (prefs.engineId === 'stockfish' || prefs.engineId === 'maia' || prefs.engineId === 'lc0')
      ? prefs.engineId
      : fallback.enginePreferences.engineId
  const rating =
    prefs && typeof prefs.rating === 'number'
      ? Math.max(800, Math.min(3000, Math.round(prefs.rating)))
      : fallback.enginePreferences.rating
  const maiaRating =
    prefs && typeof prefs.maiaRating === 'number'
      ? Math.max(1100, Math.min(1900, Math.round(prefs.maiaRating / 100) * 100))
      : fallback.enginePreferences.maiaRating
  const lc0ModelId: Lc0ModelId =
    prefs &&
    (prefs.lc0ModelId === 'tinygyal-8' ||
      prefs.lc0ModelId === 'lc0-10-4238' ||
      prefs.lc0ModelId === 't1-256x10')
      ? prefs.lc0ModelId
      : fallback.enginePreferences.lc0ModelId
  const color =
    prefs && (prefs.color === 'white' || prefs.color === 'black' || prefs.color === 'random')
      ? prefs.color
      : fallback.enginePreferences.color
  const openingId =
    prefs && typeof prefs.openingId === 'string' ? prefs.openingId : fallback.enginePreferences.openingId

  return {
    version: 1,
    streakDays: typeof obj.streakDays === 'number' && obj.streakDays >= 0 ? obj.streakDays : 0,
    lastPracticeDate: typeof obj.lastPracticeDate === 'string' ? obj.lastPracticeDate : null,
    soundEnabled: typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : true,
    openings: normalizedOpenings,
    enginePreferences: { engineId, rating, maiaRating, lc0ModelId, color, openingId },
  }
}

export function loadProgress(): UserProgress {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultProgress()
  }
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY)
    if (!raw) {
      return createDefaultProgress()
    }
    return normalizeProgress(JSON.parse(raw))
  } catch {
    return createDefaultProgress()
  }
}

export function saveProgress(progress: UserProgress): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return
  }
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress))
  } catch {
    // Ignore quota errors cleanly
  }
}

export function getOpeningDailyState(
  progress: UserProgress,
  opening: OpeningDefinition,
  todayIso: string = getLocalDateIso(),
): OpeningDailyState {
  const opProgress = progress.openings[opening.id] ?? createDefaultOpeningProgress()
  const unlockedCount = Math.max(1, Math.min(opening.lines.length, opProgress.unlockedCount))
  const unlockedLines = opening.lines.slice(0, unlockedCount)
  const lockedLines = opening.lines.slice(unlockedCount)

  const reviewedTodayIds = opProgress.reviewedTodayByDate[todayIso] ?? []
  const pendingReviewIds = unlockedLines
    .filter((line) => !reviewedTodayIds.includes(line.id))
    .map((line) => line.id)

  const recommendedLineId = pendingReviewIds[0] ?? opening.lines[0].id

  const allUnlockedReviewedToday = pendingReviewIds.length === 0
  const allLinesMastered = opening.lines.every((line) =>
    opProgress.masteredLineIds.includes(line.id),
  )

  return {
    unlockedLines,
    lockedLines,
    reviewedTodayIds,
    pendingReviewIds,
    recommendedLineId,
    allUnlockedReviewedToday,
    allLinesMastered,
  }
}

export function isLineAccessibleToday(
  progress: UserProgress,
  opening: OpeningDefinition,
  lineId: string,
  todayIso: string = getLocalDateIso(),
): boolean {
  const daily = getOpeningDailyState(progress, opening, todayIso)
  const index = daily.unlockedLines.findIndex((line) => line.id === lineId)
  if (index === -1) {
    return false
  }
  // Every prior unlocked line must be reviewed today before advancing to later lines
  for (let i = 0; i < index; i += 1) {
    if (!daily.reviewedTodayIds.includes(daily.unlockedLines[i].id)) {
      return false
    }
  }
  return true
}

export function markDemoSeen(
  progress: UserProgress,
  openingId: string,
  lineId: string,
): UserProgress {
  const op = progress.openings[openingId] ?? createDefaultOpeningProgress()
  if (op.seenDemoLineIds.includes(lineId)) {
    return progress
  }
  return {
    ...progress,
    openings: {
      ...progress.openings,
      [openingId]: {
        ...op,
        seenDemoLineIds: [...op.seenDemoLineIds, lineId],
      },
    },
  }
}

export function completeLinePractice(
  progress: UserProgress,
  opening: OpeningDefinition,
  lineId: string,
  errors: number,
  todayIso: string = getLocalDateIso(),
): CompleteLineResult {
  const currentOp = progress.openings[opening.id] ?? createDefaultOpeningProgress()

  if (errors > 0) {
    const prevErrors = currentOp.errorsByLine[lineId] ?? 0
    return {
      passed: false,
      mustRepeat: true,
      unlockedNewLineId: null,
      nextProgress: {
        ...progress,
        openings: {
          ...progress.openings,
          [opening.id]: {
            ...currentOp,
            errorsByLine: {
              ...currentOp.errorsByLine,
              [lineId]: prevErrors + errors,
            },
          },
        },
      },
    }
  }

  const prevReviewedToday = currentOp.reviewedTodayByDate[todayIso] ?? []
  const nextReviewedToday = prevReviewedToday.includes(lineId)
    ? prevReviewedToday
    : [...prevReviewedToday, lineId]

  const nextMastered = currentOp.masteredLineIds.includes(lineId)
    ? currentOp.masteredLineIds
    : [...currentOp.masteredLineIds, lineId]

  const nextSeenDemo = currentOp.seenDemoLineIds.includes(lineId)
    ? currentOp.seenDemoLineIds
    : [...currentOp.seenDemoLineIds, lineId]

  // Prune old daily logs to keep localStorage lean (keep last 14 entries)
  const prunedReviews: Record<string, string[]> = { [todayIso]: nextReviewedToday }
  const pastDates = Object.keys(currentOp.reviewedTodayByDate)
    .filter((d) => d !== todayIso)
    .sort()
    .slice(-13)
  for (const d of pastDates) {
    prunedReviews[d] = currentOp.reviewedTodayByDate[d]
  }

  // Check if all currently unlocked lines are now reviewed today and we can unlock the next line
  const unlockedSlice = opening.lines.slice(0, currentOp.unlockedCount)
  const allReviewedNow = unlockedSlice.every((line) => nextReviewedToday.includes(line.id))
  const isLastUnlocked = unlockedSlice[unlockedSlice.length - 1]?.id === lineId

  let nextUnlockedCount = currentOp.unlockedCount
  let unlockedNewLineId: string | null = null
  if (allReviewedNow && isLastUnlocked && currentOp.unlockedCount < opening.lines.length) {
    nextUnlockedCount = currentOp.unlockedCount + 1
    unlockedNewLineId = opening.lines[currentOp.unlockedCount].id
  }

  let nextStreak = progress.streakDays
  let nextLastPracticeDate = progress.lastPracticeDate
  if (!progress.lastPracticeDate) {
    nextStreak = 1
    nextLastPracticeDate = todayIso
  } else {
    const diff = daysBetweenIso(progress.lastPracticeDate, todayIso)
    if (diff === 1) {
      nextStreak = progress.streakDays + 1
      nextLastPracticeDate = todayIso
    } else if (diff > 1 || progress.streakDays === 0) {
      nextStreak = 1
      nextLastPracticeDate = todayIso
    } else if (diff === 0) {
      nextLastPracticeDate = todayIso
    }
    // If diff < 0 (clock skew), keep existing streak and lastPracticeDate
  }

  return {
    passed: true,
    mustRepeat: false,
    unlockedNewLineId,
    nextProgress: {
      ...progress,
      streakDays: nextStreak,
      lastPracticeDate: nextLastPracticeDate,
      openings: {
        ...progress.openings,
        [opening.id]: {
          ...currentOp,
          unlockedCount: nextUnlockedCount,
          masteredLineIds: nextMastered,
          reviewedTodayByDate: prunedReviews,
          seenDemoLineIds: nextSeenDemo,
        },
      },
    },
  }
}

export function getEffectiveStreak(
  progress: UserProgress,
  todayIso: string = getLocalDateIso(),
): number {
  if (!progress.lastPracticeDate || progress.streakDays <= 0) {
    return 0
  }
  const diff = daysBetweenIso(progress.lastPracticeDate, todayIso)
  return diff <= 1 ? progress.streakDays : 0
}

export function getTotalMasteredLines(progress: UserProgress): {
  mastered: number
  total: number
} {
  let mastered = 0
  let total = 0
  for (const opening of OPENINGS) {
    total += opening.lines.length
    const op = progress.openings[opening.id]
    if (op) {
      mastered += opening.lines.filter((l) => op.masteredLineIds.includes(l.id)).length
    }
  }
  return { mastered, total }
}
