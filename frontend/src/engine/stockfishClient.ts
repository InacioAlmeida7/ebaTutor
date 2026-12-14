import { createCachedStockfishWorker } from './stockfishCache'
import { buildGoCommand, buildStrengthCommands, clampRating, parseBestMove } from './stockfishConfig'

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
  private currentRating: number | null = null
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
          if (!settled && predicate(line)) {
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

      const clamped = clampRating(rating)
      if (this.currentRating !== clamped) {
        const optionCmds = buildStrengthCommands(clamped)
        await this.sendAndWait([...optionCmds, 'isready'], (l) => l.trim() === 'readyok', 5_000)
        this.currentRating = clamped
      }

      if (this.disposed || token !== this.searchToken) {
        return null
      }

      this.searchActive = true
      try {
        const goCmd = buildGoCommand(clamped)
        const bestMoveLine = await this.sendAndWait(
          [`position fen ${fen}`, goCmd],
          (line) => line.trim().startsWith('bestmove '),
          10_000,
        )
        this.searchActive = false

        if (this.disposed || token !== this.searchToken) {
          return null
        }

        return parseBestMove(bestMoveLine)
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
