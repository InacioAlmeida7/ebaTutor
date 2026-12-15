export interface EngineEval {
  scoreCp: number | null // Centipawns from White's perspective
  mateIn: number | null // Positive = White mates in N, Negative = Black mates in N, 0 = already mated
  whiteWinProb: number // 0..1 for smooth EvalBar fill
  bestMove: string | null // UCI move (e.g. "e2e4", "e7e8q")
}

export interface AnalysisLine {
  multipv: number // 1-based rank
  depth: number
  scoreCp: number | null // Centipawns from White's perspective
  mateIn: number | null // Positive = White mates in N, Negative = Black mates in N
  whiteWinProb: number
  pvUci: string[]
}

export interface MultiPvEval {
  primary: EngineEval
  depth: number
  lines: AnalysisLine[]
}

export function cpToWhiteWinProb(cp: number): number {
  const safeCp = Number.isFinite(cp) ? cp : 0
  const prob = 1 / (1 + Math.exp(-0.00368208 * safeCp))
  return Math.max(0.03, Math.min(0.97, prob))
}

export function mateToWhiteWinProb(mateIn: number): number {
  if (mateIn === 0) {
    return 0.5
  }
  return mateIn > 0 ? 1 : 0
}

export function formatEvalLabel(evalData: EngineEval | null): string {
  if (!evalData) {
    return '0.0'
  }
  if (evalData.mateIn !== null) {
    if (evalData.mateIn === 0) {
      return '#'
    }
    const prefix = evalData.mateIn > 0 ? 'M' : '-M'
    return `${prefix}${Math.abs(evalData.mateIn)}`
  }
  if (evalData.scoreCp === null || !Number.isFinite(evalData.scoreCp)) {
    return '0.0'
  }
  const pawns = evalData.scoreCp / 100
  if (Math.abs(pawns) < 0.05) {
    return '0.0'
  }
  const sign = pawns > 0 ? '+' : ''
  return `${sign}${pawns.toFixed(1)}`
}

function softmax3(a: number, b: number, c: number): [number, number, number] {
  const m = Math.max(a, b, c)
  const ea = Math.exp(a - m)
  const eb = Math.exp(b - m)
  const ec = Math.exp(c - m)
  const sum = ea + eb + ec
  if (sum <= 0 || !Number.isFinite(sum)) {
    return [1 / 3, 1 / 3, 1 / 3]
  }
  return [ea / sum, eb / sum, ec / sum]
}

export function wdlToWhiteEval(
  wdlOrValue: { wdl?: [number, number, number]; value?: number },
  isBlackToMove: boolean,
): { scoreCp: number; whiteWinProb: number } {
  let stmQ = 0
  let stmWinProb = 0.5

  if (wdlOrValue.wdl) {
    let [w, d, l] = wdlOrValue.wdl
    const sum = w + d + l
    if (w < 0 || d < 0 || l < 0 || Math.abs(sum - 1) > 0.05) {
      ;[w, d, l] = softmax3(w, d, l)
    } else if (sum > 0 && Math.abs(sum - 1) > 1e-6) {
      w /= sum
      d /= sum
      l /= sum
    }
    stmQ = w - l
    stmWinProb = w + 0.5 * d
  } else if (typeof wdlOrValue.value === 'number' && Number.isFinite(wdlOrValue.value)) {
    stmQ = Math.max(-1, Math.min(1, wdlOrValue.value))
    stmWinProb = (stmQ + 1) / 2
  }

  const whiteQ = isBlackToMove ? -stmQ : stmQ
  const whiteWinProb = Math.max(
    0.02,
    Math.min(0.98, isBlackToMove ? 1 - stmWinProb : stmWinProb),
  )

  const clampedQ = Math.max(-0.98, Math.min(0.98, whiteQ))
  const rawCp = Math.round(111.7 * Math.tan(1.562 * clampedQ))
  const scoreCp = Math.max(-1000, Math.min(1000, rawCp))

  return { scoreCp, whiteWinProb }
}
