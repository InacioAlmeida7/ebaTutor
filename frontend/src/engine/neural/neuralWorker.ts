import * as ort from 'onnxruntime-web'
import { wdlToWhiteEval } from '../evalTypes'
import { decodePolicyOutput, encodeFenHistory } from './encoding'

type WorkerRequest =
  | {
      type: 'init'
      requestId: number
      modelId: string
      modelBuffer: ArrayBuffer
    }
  | {
      type: 'predict'
      requestId: number
      modelId?: string
      fenHistory: string[]
      legalMoves: string[]
      isBlack: boolean
      temperature: number
    }

type WorkerResponse =
  | {
      type: 'ready'
      requestId: number
      modelId: string
      provider: string
    }
  | {
      type: 'result'
      requestId: number
      move: string
      confidence: number
      scoreCp: number
      whiteWinProb: number
    }
  | {
      type: 'error'
      requestId: number
      message: string
    }

const ORT_WASM_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/'
const MAX_CACHED_SESSIONS = 2

interface LoadedSession {
  session: ort.InferenceSession
  inputName: string
  policyOutputName: string
  wdlOutputName: string | null
  valueOutputName: string | null
}

const sessionCache = new Map<string, LoadedSession>()
let activeModelId: string | null = null

function touchSession(modelId: string, loaded: LoadedSession): void {
  sessionCache.delete(modelId)
  sessionCache.set(modelId, loaded)
  activeModelId = modelId
}

async function initSession(modelId: string, modelBuffer: ArrayBuffer): Promise<string> {
  const existing = sessionCache.get(modelId)
  if (existing) {
    touchSession(modelId, existing)
    return 'cached'
  }

  while (sessionCache.size >= MAX_CACHED_SESSIONS) {
    const oldestKey = sessionCache.keys().next().value as string | undefined
    if (!oldestKey) {
      break
    }
    const oldest = sessionCache.get(oldestKey)
    sessionCache.delete(oldestKey)
    if (oldest) {
      await oldest.session.release().catch(() => undefined)
    }
  }

  ort.env.wasm.wasmPaths = ORT_WASM_CDN
  ort.env.wasm.numThreads = 1

  const data = new Uint8Array(modelBuffer)
  let session: ort.InferenceSession
  let usedProvider = 'wasm'

  if (typeof navigator !== 'undefined' && 'gpu' in navigator) {
    try {
      session = await ort.InferenceSession.create(data, {
        executionProviders: ['webgpu', 'wasm'],
      })
      usedProvider = 'webgpu'
    } catch {
      session = await ort.InferenceSession.create(data, {
        executionProviders: ['wasm'],
      })
      usedProvider = 'wasm'
    }
  } else {
    session = await ort.InferenceSession.create(data, {
      executionProviders: ['wasm'],
    })
  }

  const loaded: LoadedSession = {
    session,
    inputName: session.inputNames[0] ?? '/input/planes',
    policyOutputName:
      session.outputNames.find((n) => n.toLowerCase().includes('policy')) ??
      session.outputNames[0] ??
      '',
    wdlOutputName: session.outputNames.find((n) => n.toLowerCase().includes('wdl')) ?? null,
    valueOutputName:
      session.outputNames.find(
        (n) => n.toLowerCase().includes('value') && !n.toLowerCase().includes('wdl'),
      ) ?? null,
  }
  touchSession(modelId, loaded)

  return usedProvider
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data
  try {
    if (msg.type === 'init') {
      const provider = await initSession(msg.modelId, msg.modelBuffer)
      const response: WorkerResponse = {
        type: 'ready',
        requestId: msg.requestId,
        modelId: msg.modelId,
        provider,
      }
      self.postMessage(response)
      return
    }

    if (msg.type === 'predict') {
      const targetId = msg.modelId ?? activeModelId
      const target = targetId ? sessionCache.get(targetId) : undefined
      if (!target || !target.policyOutputName) {
        throw new Error('Modelo neural não inicializado')
      }
      if (targetId) {
        touchSession(targetId, target)
      }

      const planes = encodeFenHistory(msg.fenHistory)
      const inputTensor = new ort.Tensor('float32', planes, [1, 112, 8, 8])
      const outputs = await target.session.run({ [target.inputName]: inputTensor })
      const policyTensor = outputs[target.policyOutputName]
      if (!policyTensor) {
        throw new Error('Saída de política não encontrada no modelo ONNX')
      }

      const logits = new Float32Array(policyTensor.data as ArrayLike<number>)
      const decoded = decodePolicyOutput(logits, msg.legalMoves, msg.isBlack, msg.temperature)

      let wdl: [number, number, number] | undefined
      let value: number | undefined

      const wdlTensor = target.wdlOutputName ? outputs[target.wdlOutputName] : undefined
      if (wdlTensor && wdlTensor.data.length >= 3) {
        const arr = wdlTensor.data as ArrayLike<number>
        wdl = [Number(arr[0]), Number(arr[1]), Number(arr[2])]
      } else {
        const valueTensor = target.valueOutputName ? outputs[target.valueOutputName] : undefined
        if (valueTensor && valueTensor.data.length >= 1) {
          value = Number((valueTensor.data as ArrayLike<number>)[0])
        }
      }

      const evalMetrics = wdlToWhiteEval({ wdl, value }, msg.isBlack)

      const response: WorkerResponse = {
        type: 'result',
        requestId: msg.requestId,
        move: decoded.move,
        confidence: decoded.confidence,
        scoreCp: evalMetrics.scoreCp,
        whiteWinProb: evalMetrics.whiteWinProb,
      }
      self.postMessage(response)
    }
  } catch (err) {
    const response: WorkerResponse = {
      type: 'error',
      requestId: msg.requestId,
      message: err instanceof Error ? err.message : 'Erro na inferência neural ONNX',
    }
    self.postMessage(response)
  }
}
