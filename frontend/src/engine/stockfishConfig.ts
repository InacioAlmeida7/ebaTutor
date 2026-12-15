export const STOCKFISH_JS_URL = '/engine/stockfish-19-lite-single.js'
export const STOCKFISH_WASM_URL = '/engine/stockfish-19-lite-single.wasm'
export const STOCKFISH_CACHE_NAME = 'ebatutor-stockfish-v1'
export const STOCKFISH_CACHED_FLAG_KEY = 'ebatutor_stockfish_cached_v1'
export const STOCKFISH_TOTAL_BYTES = 28360 + 1845971
export const ENGINE_MIN_THINK_MS = 1300

export function getRemainingEngineDelayMs(
  elapsedMs: number,
  minDelayMs: number = ENGINE_MIN_THINK_MS,
): number {
  const safeElapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0
  return Math.max(0, Math.round(minDelayMs - safeElapsed))
}

export const RATING_PRESETS = [
  { rating: 900, label: 'Iniciante' },
  { rating: 1350, label: 'Casual' },
  { rating: 1800, label: 'Intermediário' },
  { rating: 2400, label: 'Avançado' },
] as const

export function clampRating(rating: number): number {
  if (!Number.isFinite(rating)) {
    return 1350
  }
  return Math.max(800, Math.min(3000, Math.round(rating)))
}

export function getStrengthDescription(rating: number): string {
  const clamped = clampRating(rating)
  if (clamped < 1320) {
    const skill = Math.max(0, Math.min(4, Math.floor((clamped - 800) / 110)))
    return `Modo iniciante (Skill Level ${skill})`
  }
  return `UCI Elo ${clamped}`
}

export function buildStrengthCommands(rating: number): string[] {
  const clamped = clampRating(rating)
  if (clamped < 1320) {
    const skill = Math.max(0, Math.min(4, Math.floor((clamped - 800) / 110)))
    return [
      'setoption name UCI_LimitStrength value false',
      `setoption name Skill Level value ${skill}`,
      'setoption name Hash value 16',
    ]
  }
  const uciElo = Math.min(3190, clamped)
  return [
    'setoption name UCI_LimitStrength value true',
    `setoption name UCI_Elo value ${uciElo}`,
    'setoption name Hash value 16',
  ]
}

export function buildGoCommand(rating: number): string {
  const clamped = clampRating(rating)
  if (clamped < 1320) {
    const depth = 3 + Math.floor((clamped - 800) / 150)
    return `go depth ${depth} movetime 250`
  }
  if (clamped <= 1700) {
    return 'go movetime 350'
  }
  if (clamped <= 2200) {
    return 'go movetime 550'
  }
  return 'go movetime 800'
}

export function parseBestMove(line: string): string | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith('bestmove ')) {
    return null
  }
  const parts = trimmed.split(/\s+/)
  const move = parts[1]
  if (!move || move === '(none)') {
    return null
  }
  return move
}

export function parseUciInfoScore(
  line: string,
): { scoreCp: number | null; mateIn: number | null } | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith('info ') || /\b(?:upperbound|lowerbound)\b/.test(trimmed)) {
    return null
  }
  const cpMatch = /\bscore\s+cp\s+(-?\d+)\b/.exec(trimmed)
  if (cpMatch) {
    const scoreCp = Number.parseInt(cpMatch[1], 10)
    if (Number.isFinite(scoreCp)) {
      return { scoreCp, mateIn: null }
    }
  }
  const mateMatch = /\bscore\s+mate\s+(-?\d+)\b/.exec(trimmed)
  if (mateMatch) {
    const mateIn = Number.parseInt(mateMatch[1], 10)
    if (Number.isFinite(mateIn)) {
      return { scoreCp: null, mateIn }
    }
  }
  return null
}

export interface ParsedUciInfoLine {
  multipv: number
  depth: number
  scoreCp: number | null
  mateIn: number | null
  pv: string[]
}

export function parseUciInfoLine(line: string): ParsedUciInfoLine | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith('info ') || /\b(?:upperbound|lowerbound)\b/.test(trimmed)) {
    return null
  }

  const score = parseUciInfoScore(trimmed)
  if (!score) {
    return null
  }

  const pvMatch = /\bpv\s+(.+)$/.exec(trimmed)
  if (!pvMatch) {
    return null
  }
  const pv = pvMatch[1].trim().split(/\s+/).filter(Boolean)
  if (pv.length === 0) {
    return null
  }

  const depthMatch = /\bdepth\s+(\d+)\b/.exec(trimmed)
  const depth = depthMatch ? Number.parseInt(depthMatch[1], 10) : 0
  if (!Number.isFinite(depth) || depth <= 0) {
    return null
  }

  const multipvMatch = /\bmultipv\s+(\d+)\b/.exec(trimmed)
  const parsedMultipv = multipvMatch ? Number.parseInt(multipvMatch[1], 10) : 1
  const multipv = Number.isFinite(parsedMultipv) && parsedMultipv >= 1 ? parsedMultipv : 1

  return {
    multipv,
    depth,
    scoreCp: score.scoreCp,
    mateIn: score.mateIn,
    pv,
  }
}
