import type { AnalysisLine, EngineEval, MultiPvEval } from './evalTypes'
import { cpToWhiteWinProb, mateToWhiteWinProb } from './evalTypes'
import { createCachedStockfishWorker } from './stockfishCache'
import {
  buildGoCommand,
  buildStrengthCommands,
  clampRating,
  parseBestMove,
  parseUciInfoLine,
  parseUciInfoScore,
} from './stockfishConfig'

function rawScoreToWhiteEval(
  rawScore: { scoreCp: number | null; mateIn: number | null },
  isBlackToMove: boolean,
): { scoreCp: number | null; mateIn: number | null; whiteWinProb: number } {
  if (rawScore.mateIn !== null) {
    const whiteMate = isBlackToMove ? -rawScore.mateIn : rawScore.mateIn
    return {
      scoreCp: null,
      mateIn: whiteMate,
      whiteWinProb: mateToWhiteWinProb(whiteMate),
    }
  }
  const rawCp = rawScore.scoreCp ?? 0
  const whiteCp = isBlackToMove ? -rawCp : rawCp
  return {
    scoreCp: whiteCp,
    mateIn: null,
    whiteWinProb: cpToWhiteWinProb(whiteCp),
  }
}

function toWhiteEval(
  rawScore: { scoreCp: number | null; mateIn: number | null } | null,
  bestMove: string | null,
  isBlackToMove: boolean,
): EngineEval | null {
  if (!rawScore && !bestMove) {
    return null
  }
  if (!rawScore) {
    return {
      scoreCp: 0,
      mateIn: null,
      whiteWinProb: 0.5,
      bestMove,
    }
  }
  return {
    ...rawScoreToWhiteEval(rawScore, isBlackToMove),
    bestMove,
  }
}

interface PendingWait {
  onLine: (line: string) => void
  abort: (err: Error) => void
}

export type WorkerFactory = () => Promise<{ worker: Worker; revoke: () => void }>

export class StockfishClient {
  private worker: Worker | null = null
  private revokeUrls: (() => void) | null = null
  private readyPromise: Promise<void> | null = null
  private disposed = false
  private currentStrengthMode: string | null = null
  private currentMultiPv = 1
  private searchToken = 0
  private searchActive = false
  private pendingWaits: Set<PendingWait> = new Set()
  private commandQueue: Promise<void> = Promise.resolve()
  private workerFactory: WorkerFactory

  constructor(workerFactory: WorkerFactory = createCachedStockfishWorker) {
    this.workerFactory = workerFactory
  }

  async init(): Promise<void> {
    if (this.disposed) {
      throw new Error('StockfishClient já foi encerrado')
    }
    if (this.readyPromise) {
      return this.readyPromise
    }

    this.readyPromise = (async () => {
      let created: { worker: Worker; revoke: () => void } | null = null
      try {
        created = await this.workerFactory()
        if (this.disposed) {
          created.worker.terminate()
          created.revoke()
          return
        }
        this.worker = created.worker
        this.revokeUrls = created.revoke

        created.worker.onmessage = (event: MessageEvent<unknown>) => {
          const text = typeof event.data === 'string' ? event.data : String(event.data ?? '')
          for (const wait of [...this.pendingWaits]) {
            wait.onLine(text)
          }
        }

        created.worker.onerror = () => {
          this.rejectAllWaits(new Error('Falha ao iniciar o Stockfish WASM no navegador.'))
        }

        await this.sendAndWait('uci', (line) => line.trim() === 'uciok', 15_000)
        await this.sendAndWait('isready', (line) => line.trim() === 'readyok', 10_000)

        // Release Blob URLs once WASM is compiled and worker is ready
        this.revokeUrls?.()
        this.revokeUrls = null
      } catch (err) {
        this.rejectAllWaits(
          err instanceof Error ? err : new Error('Erro ao inicializar o Stockfish.'),
        )
        if (this.worker) {
          this.worker.terminate()
          this.worker = null
        }
        if (this.revokeUrls) {
          this.revokeUrls()
          this.revokeUrls = null
        } else if (created) {
          created.revoke()
        }
        this.readyPromise = null
        throw err
      }
    })()

    return this.readyPromise
  }

  private rejectAllWaits(err: Error): void {
    for (const wait of [...this.pendingWaits]) {
      wait.abort(err)
    }
    this.pendingWaits.clear()
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.commandQueue.then(task, task)
    this.commandQueue = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  private sendAndWait(
    command: string | string[],
    predicate: (line: string) => boolean,
    timeoutMs: number,
    onLine?: (line: string) => void,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.worker || this.disposed) {
        reject(new Error('Engine indisponível'))
        return
      }

      let settled = false
      const cleanup = () => {
        globalThis.clearTimeout(timer)
        this.pendingWaits.delete(wait)
      }

      const timer = globalThis.setTimeout(() => {
        if (!settled) {
          settled = true
          cleanup()
          reject(new Error('Timeout aguardando resposta da engine'))
        }
      }, timeoutMs)

      const wait: PendingWait = {
        onLine: (line: string) => {
          if (settled) {
            return
          }
          onLine?.(line)
          if (predicate(line)) {
            settled = true
            cleanup()
            resolve(line)
          }
        },
        abort: (err: Error) => {
          if (!settled) {
            settled = true
            cleanup()
            reject(err)
          }
        },
      }

      this.pendingWaits.add(wait)
      const commands = Array.isArray(command) ? command : [command]
      for (const cmd of commands) {
        this.worker.postMessage(cmd)
      }
    })
  }

  stopSearch(): void {
    this.searchToken += 1
    if (this.worker && !this.disposed && this.searchActive) {
      this.worker.postMessage('stop')
    }
  }

  private async ensureMultiPv(count: number): Promise<void> {
    if (this.currentMultiPv === count) {
      return
    }
    await this.sendAndWait(
      [`setoption name MultiPV value ${count}`, 'isready'],
      (l) => l.trim() === 'readyok',
      5_000,
    )
    this.currentMultiPv = count
  }

  private async ensureAnalysisMode(): Promise<void> {
    if (this.currentStrengthMode === 'analysis') {
      return
    }
    const analysisCmds = [
      'setoption name UCI_LimitStrength value false',
      'setoption name Skill Level value 20',
      'setoption name Hash value 16',
    ]
    await this.sendAndWait([...analysisCmds, 'isready'], (l) => l.trim() === 'readyok', 5_000)
    this.currentStrengthMode = 'analysis'
  }

  async newGame(): Promise<void> {
    this.stopSearch()
    await this.init()
    return this.enqueue(async () => {
      if (!this.worker || this.disposed) {
        return
      }
      this.searchActive = false
      await this.sendAndWait(['ucinewgame', 'isready'], (l) => l.trim() === 'readyok', 8_000)
    })
  }

  async getBestMove(fen: string, rating: number): Promise<string | null> {
    const res = await this.getBestMoveWithEval(fen, rating)
    return res.move
  }

  async getBestMoveWithEval(
    fen: string,
    rating: number,
  ): Promise<{ move: string | null; eval: EngineEval | null }> {
    const token = ++this.searchToken
    await this.init()

    return this.enqueue(async () => {
      if (this.disposed || !this.worker || token !== this.searchToken) {
        return { move: null, eval: null }
      }

      if (this.searchActive) {
        this.worker.postMessage('stop')
        await this.sendAndWait('isready', (l) => l.trim() === 'readyok', 5_000)
        this.searchActive = false
      }

      if (this.disposed || token !== this.searchToken) {
        return { move: null, eval: null }
      }

      await this.ensureMultiPv(1)
      if (this.disposed || token !== this.searchToken) {
        return { move: null, eval: null }
      }

      const clamped = clampRating(rating)
      const modeKey = `rating:${clamped}`
      if (this.currentStrengthMode !== modeKey) {
        const optionCmds = buildStrengthCommands(clamped)
        await this.sendAndWait([...optionCmds, 'isready'], (l) => l.trim() === 'readyok', 5_000)
        this.currentStrengthMode = modeKey
      }

      if (this.disposed || token !== this.searchToken) {
        return { move: null, eval: null }
      }

      this.searchActive = true
      let latestScore: { scoreCp: number | null; mateIn: number | null } | null = null
      try {
        const goCmd = buildGoCommand(clamped)
        const bestMoveLine = await this.sendAndWait(
          [`position fen ${fen}`, goCmd],
          (line) => line.trim().startsWith('bestmove '),
          10_000,
          (line) => {
            const parsed = parseUciInfoScore(line)
            if (parsed) {
              latestScore = parsed
            }
          },
        )
        this.searchActive = false

        if (this.disposed || token !== this.searchToken) {
          return { move: null, eval: null }
        }

        const move = parseBestMove(bestMoveLine)
        const isBlackToMove = fen.split(' ')[1] === 'b'
        return {
          move,
          eval: toWhiteEval(latestScore, move, isBlackToMove),
        }
      } catch (err) {
        this.searchActive = false
        throw err
      }
    })
  }

  async evaluatePosition(
    fen: string,
    options: { depth?: number; movetime?: number } = {},
  ): Promise<EngineEval | null> {
    const token = ++this.searchToken
    await this.init()

    return this.enqueue(async () => {
      if (this.disposed || !this.worker || token !== this.searchToken) {
        return null
      }

      if (this.searchActive) {
        this.worker.postMessage('stop')
        await this.sendAndWait('isready', (l) => l.trim() === 'readyok', 5_000)
        this.searchActive = false
      }

      if (this.disposed || token !== this.searchToken) {
        return null
      }

      await this.ensureAnalysisMode()
      await this.ensureMultiPv(1)

      if (this.disposed || token !== this.searchToken) {
        return null
      }

      const depth = options.depth ?? 10
      const movetime = options.movetime ?? 120
      this.searchActive = true
      let latestScore: { scoreCp: number | null; mateIn: number | null } | null = null
      try {
        const bestMoveLine = await this.sendAndWait(
          [`position fen ${fen}`, `go depth ${depth} movetime ${movetime}`],
          (line) => line.trim().startsWith('bestmove '),
          10_000,
          (line) => {
            const parsed = parseUciInfoScore(line)
            if (parsed) {
              latestScore = parsed
            }
          },
        )
        this.searchActive = false

        if (this.disposed || token !== this.searchToken) {
          return null
        }

        const bestMove = parseBestMove(bestMoveLine)
        const isBlackToMove = fen.split(' ')[1] === 'b'
        return toWhiteEval(latestScore, bestMove, isBlackToMove)
      } catch (err) {
        this.searchActive = false
        throw err
      }
    })
  }

  async analyzePosition(
    fen: string,
    options: {
      depth?: number
      movetime?: number
      multiPv?: number
      onUpdate?: (result: MultiPvEval) => void
    } = {},
  ): Promise<MultiPvEval | null> {
    const token = ++this.searchToken
    await this.init()

    return this.enqueue(async () => {
      if (this.disposed || !this.worker || token !== this.searchToken) {
        return null
      }

      if (this.searchActive) {
        this.worker.postMessage('stop')
        await this.sendAndWait('isready', (l) => l.trim() === 'readyok', 5_000)
        this.searchActive = false
      }

      if (this.disposed || token !== this.searchToken) {
        return null
      }

      const multiPv = Math.max(1, Math.min(3, Math.round(options.multiPv ?? 3)))
      await this.ensureAnalysisMode()
      await this.ensureMultiPv(multiPv)

      if (this.disposed || token !== this.searchToken) {
        return null
      }

      const depth = options.depth ?? 14
      const movetime = options.movetime ?? 650
      const isBlackToMove = fen.split(' ')[1] === 'b'
      const linesByPv = new Map<number, AnalysisLine>()
      let highestDepth = 0
      let lastEmittedDepth = 0
      let lastEmittedLineCount = 0
      let fallbackScore: { scoreCp: number | null; mateIn: number | null } | null = null

      const buildSnapshot = (fallbackBestMove: string | null = null): MultiPvEval => {
        const sorted = Array.from(linesByPv.values()).sort((a, b) => a.multipv - b.multipv)
        if (sorted.length > 0) {
          const top = sorted[0]
          return {
            primary: {
              scoreCp: top.scoreCp,
              mateIn: top.mateIn,
              whiteWinProb: top.whiteWinProb,
              bestMove: top.pvUci[0] ?? fallbackBestMove,
            },
            depth: Math.max(highestDepth, top.depth),
            lines: sorted,
          }
        }
        return {
          primary: toWhiteEval(fallbackScore, fallbackBestMove, isBlackToMove) ?? {
            scoreCp: 0,
            mateIn: null,
            whiteWinProb: 0.5,
            bestMove: fallbackBestMove,
          },
          depth: highestDepth,
          lines: [],
        }
      }

      this.searchActive = true
      try {
        const bestMoveLine = await this.sendAndWait(
          [`position fen ${fen}`, `go depth ${depth} movetime ${movetime}`],
          (line) => line.trim().startsWith('bestmove '),
          12_000,
          (line) => {
            if (token !== this.searchToken) {
              return
            }
            const parsedLine = parseUciInfoLine(line)
            if (!parsedLine) {
              const bareScore = parseUciInfoScore(line)
              if (bareScore) {
                fallbackScore = bareScore
              }
              return
            }
            if (parsedLine.multipv > multiPv) {
              return
            }
            const evalScores = rawScoreToWhiteEval(
              { scoreCp: parsedLine.scoreCp, mateIn: parsedLine.mateIn },
              isBlackToMove,
            )
            linesByPv.set(parsedLine.multipv, {
              multipv: parsedLine.multipv,
              depth: parsedLine.depth,
              scoreCp: evalScores.scoreCp,
              mateIn: evalScores.mateIn,
              whiteWinProb: evalScores.whiteWinProb,
              pvUci: parsedLine.pv,
            })
            if (parsedLine.depth > highestDepth) {
              highestDepth = parsedLine.depth
            }
            const expectedCount = Math.min(multiPv, linesByPv.size)
            const hasMoreLines = linesByPv.size > lastEmittedLineCount
            const depthAdvanced = parsedLine.depth > lastEmittedDepth && parsedLine.multipv >= expectedCount
            if (options.onUpdate && (hasMoreLines || depthAdvanced)) {
              lastEmittedDepth = Math.max(lastEmittedDepth, parsedLine.depth)
              lastEmittedLineCount = linesByPv.size
              options.onUpdate(buildSnapshot())
            }
          },
        )
        this.searchActive = false

        if (this.disposed || token !== this.searchToken) {
          return null
        }

        const bestMove = parseBestMove(bestMoveLine)
        return buildSnapshot(bestMove)
      } catch (err) {
        this.searchActive = false
        throw err
      }
    })
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    this.searchToken += 1
    this.searchActive = false
    this.rejectAllWaits(new Error('Engine encerrada'))
    if (this.worker) {
      try {
        this.worker.postMessage('quit')
      } catch {
        // Ignore postMessage errors on shutdown
      }
      this.worker.terminate()
      this.worker = null
    }
    this.revokeUrls?.()
    this.revokeUrls = null
  }
}
