import type { EngineEval } from '../evalTypes'
import { loadCachedNeuralModelBuffer } from './modelCache'
import type { NeuralModelSpec } from './models'

interface NeuralWorkerResult {
  type: 'result'
  move: string
  confidence: number
  scoreCp: number
  whiteWinProb: number
}

interface PendingRequest {
  resolve: (value: unknown) => void
  reject: (err: Error) => void
  timer: number
}

const MAX_LOADED_MODELS = 2

export class NeuralEngineClient {
  private worker: Worker | null = null
  private loadedModelOrder: string[] = []
  private nextRequestId = 1
  private searchToken = 0
  private disposed = false
  private pending = new Map<number, PendingRequest>()

  private ensureWorker(): Worker {
    if (this.disposed) {
      throw new Error('NeuralEngineClient encerrado')
    }
    if (this.worker) {
      return this.worker
    }

    const worker = new Worker(new URL('./neuralWorker.ts', import.meta.url), {
      type: 'module',
    })

    worker.onmessage = (
      event: MessageEvent<
        | { type: 'ready'; requestId: number; modelId: string }
        | (NeuralWorkerResult & { requestId: number })
        | { type: 'error'; requestId: number; message: string }
      >,
    ) => {
      const msg = event.data
      const entry = this.pending.get(msg.requestId)
      if (!entry) {
        return
      }
      globalThis.clearTimeout(entry.timer)
      this.pending.delete(msg.requestId)

      if (msg.type === 'error') {
        entry.reject(new Error(msg.message))
      } else {
        entry.resolve(msg)
      }
    }

    worker.onerror = () => {
      this.rejectAll(new Error('Falha ao iniciar o Web Worker da rede neural ONNX.'))
    }

    this.worker = worker
    return worker
  }

  private rejectAll(err: Error): void {
    for (const entry of this.pending.values()) {
      globalThis.clearTimeout(entry.timer)
      entry.reject(err)
    }
    this.pending.clear()
  }

  private sendRequest<T>(
    payload: Record<string, unknown>,
    transfer: Transferable[] = [],
    timeoutMs = 30_000,
  ): Promise<T> {
    const worker = this.ensureWorker()
    const requestId = this.nextRequestId++

    return new Promise<T>((resolve, reject) => {
      const timer = globalThis.setTimeout(() => {
        this.pending.delete(requestId)
        reject(new Error('Tempo esgotado aguardando a rede neural.'))
      }, timeoutMs)

      this.pending.set(requestId, {
        resolve: resolve as (v: unknown) => void,
        reject,
        timer: timer as unknown as number,
      })

      worker.postMessage({ ...payload, requestId }, transfer)
    })
  }

  private markModelLoaded(modelId: string): void {
    this.loadedModelOrder = this.loadedModelOrder.filter((id) => id !== modelId)
    this.loadedModelOrder.push(modelId)
    if (this.loadedModelOrder.length > MAX_LOADED_MODELS) {
      this.loadedModelOrder.shift()
    }
  }

  async ensureModel(model: NeuralModelSpec): Promise<void> {
    if (this.worker && this.loadedModelOrder.includes(model.id)) {
      this.markModelLoaded(model.id)
      return
    }
    const buffer = await loadCachedNeuralModelBuffer(model)
    if (this.disposed) {
      return
    }
    await this.sendRequest(
      {
        type: 'init',
        modelId: model.id,
        modelBuffer: buffer,
      },
      [buffer],
      45_000,
    )
    this.markModelLoaded(model.id)
  }

  stopSearch(): void {
    this.searchToken += 1
  }

  async getBestMove(
    model: NeuralModelSpec,
    fenHistory: string[],
    legalMoves: string[],
    isBlack: boolean,
  ): Promise<string | null> {
    const res = await this.getBestMoveWithEval(model, fenHistory, legalMoves, isBlack)
    return res.move
  }

  async getBestMoveWithEval(
    model: NeuralModelSpec,
    fenHistory: string[],
    legalMoves: string[],
    isBlack: boolean,
  ): Promise<{ move: string | null; eval: EngineEval | null }> {
    const token = ++this.searchToken
    await this.ensureModel(model)
    if (this.disposed || token !== this.searchToken) {
      return { move: null, eval: null }
    }

    const res = await this.sendRequest<NeuralWorkerResult>({
      type: 'predict',
      modelId: model.id,
      fenHistory,
      legalMoves,
      isBlack,
      temperature: model.temperature,
    })

    if (this.disposed || token !== this.searchToken) {
      return { move: null, eval: null }
    }
    return {
      move: res.move,
      eval: {
        scoreCp: res.scoreCp,
        mateIn: null,
        whiteWinProb: res.whiteWinProb,
        bestMove: res.move,
      },
    }
  }

  async evaluatePosition(
    model: NeuralModelSpec,
    fenHistory: string[],
    legalMoves: string[],
    isBlack: boolean,
    temperature = 0,
  ): Promise<EngineEval | null> {
    const token = ++this.searchToken
    await this.ensureModel(model)
    if (this.disposed || token !== this.searchToken) {
      return null
    }

    const res = await this.sendRequest<NeuralWorkerResult>({
      type: 'predict',
      modelId: model.id,
      fenHistory,
      legalMoves,
      isBlack,
      temperature,
    })

    if (this.disposed || token !== this.searchToken) {
      return null
    }
    return {
      scoreCp: res.scoreCp,
      mateIn: null,
      whiteWinProb: res.whiteWinProb,
      bestMove: res.move,
    }
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    this.searchToken += 1
    this.rejectAll(new Error('Engine neural encerrada'))
    if (this.worker) {
      this.worker.terminate()
      this.worker = null
    }
    this.loadedModelOrder = []
  }
}
