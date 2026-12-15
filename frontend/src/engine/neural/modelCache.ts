import {
  downloadAndCacheStockfish,
  isStockfishCached,
  type DownloadProgress,
} from '../stockfishCache'
import { STOCKFISH_TOTAL_BYTES } from '../stockfishConfig'
import { NEURAL_CACHE_NAME, type NeuralModelSpec } from './models'

function hasCacheStorage(): boolean {
  return typeof window !== 'undefined' && 'caches' in window
}

export async function isNeuralModelCached(model: NeuralModelSpec): Promise<boolean> {
  if (!hasCacheStorage()) {
    return false
  }
  try {
    const cache = await window.caches.open(NEURAL_CACHE_NAME)
    const match = await cache.match(model.url)
    return Boolean(match)
  } catch {
    return false
  }
}

export async function countCachedModels(models: NeuralModelSpec[]): Promise<number> {
  if (!hasCacheStorage() || models.length === 0) {
    return 0
  }
  try {
    const cache = await window.caches.open(NEURAL_CACHE_NAME)
    const matches = await Promise.all(models.map((m) => cache.match(m.url)))
    return matches.filter(Boolean).length
  } catch {
    return 0
  }
}

export async function downloadAndCacheNeuralModel(
  model: NeuralModelSpec,
  onProgress?: (progress: DownloadProgress) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(model.url, {
    mode: model.hostedOnSite ? 'same-origin' : 'cors',
    signal,
  })
  if (!response.ok) {
    throw new Error(`Falha ao baixar ${model.name} (HTTP ${response.status})`)
  }

  const lengthHeader = response.headers.get('content-length')
  const headerTotal = lengthHeader ? Number(lengthHeader) : model.sizeBytes
  const totalBytes = Number.isFinite(headerTotal) && headerTotal > 0 ? headerTotal : model.sizeBytes

  let buffer: ArrayBuffer
  if (!response.body) {
    buffer = await response.arrayBuffer()
    onProgress?.({ loaded: buffer.byteLength, total: buffer.byteLength, percent: 100 })
  } else {
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let loaded = 0

    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      if (value) {
        chunks.push(value)
        loaded += value.byteLength
        const total = Math.max(totalBytes, loaded)
        onProgress?.({
          loaded,
          total,
          percent: Math.min(100, Math.round((loaded / total) * 100)),
        })
      }
    }

    const merged = new Uint8Array(loaded)
    let offset = 0
    for (const chunk of chunks) {
      merged.set(chunk, offset)
      offset += chunk.byteLength
    }
    buffer = merged.buffer
  }

  if (hasCacheStorage()) {
    const cache = await window.caches.open(NEURAL_CACHE_NAME)
    await cache.put(
      model.url,
      new Response(buffer, {
        status: 200,
        headers: { 'Content-Type': 'application/octet-stream' },
      }),
    )
  }

  onProgress?.({ loaded: buffer.byteLength, total: buffer.byteLength, percent: 100 })
}

export async function downloadAndCacheAllModels(
  models: NeuralModelSpec[],
  includeStockfish: boolean,
  onProgress?: (progress: DownloadProgress) => void,
  signal?: AbortSignal,
): Promise<void> {
  const missingModels: NeuralModelSpec[] = []
  const cachedChecks = await Promise.all(models.map((m) => isNeuralModelCached(m)))
  for (let i = 0; i < models.length; i += 1) {
    if (!cachedChecks[i]) {
      missingModels.push(models[i])
    }
  }

  const needStockfish = includeStockfish && !(await isStockfishCached())
  const totalExpected =
    missingModels.reduce((sum, m) => sum + m.sizeBytes, 0) +
    (needStockfish ? STOCKFISH_TOTAL_BYTES : 0)

  if (totalExpected === 0) {
    onProgress?.({ loaded: 1, total: 1, percent: 100 })
    return
  }

  const loadedByTask = new Map<string, number>()
  const emitAggregate = () => {
    let loaded = 0
    for (const bytes of loadedByTask.values()) {
      loaded += bytes
    }
    const safeTotal = Math.max(totalExpected, loaded)
    onProgress?.({
      loaded,
      total: safeTotal,
      percent: Math.min(100, Math.round((loaded / safeTotal) * 100)),
    })
  }

  const tasks: Array<() => Promise<void>> = []
  if (needStockfish) {
    tasks.push(() =>
      downloadAndCacheStockfish((p) => {
        loadedByTask.set('stockfish', p.loaded)
        emitAggregate()
      }, signal),
    )
  }
  for (const model of missingModels) {
    tasks.push(() =>
      downloadAndCacheNeuralModel(
        model,
        (p) => {
          loadedByTask.set(model.id, p.loaded)
          emitAggregate()
        },
        signal,
      ),
    )
  }

  const concurrency = Math.min(3, tasks.length)
  let nextIndex = 0
  const workers = Array.from({ length: concurrency }, async () => {
    while (true) {
      if (signal?.aborted) {
        return
      }
      const idx = nextIndex
      nextIndex += 1
      if (idx >= tasks.length) {
        return
      }
      await tasks[idx]()
    }
  })

  await Promise.all(workers)
  onProgress?.({ loaded: totalExpected, total: totalExpected, percent: 100 })
}

export async function loadCachedNeuralModelBuffer(model: NeuralModelSpec): Promise<ArrayBuffer> {
  if (hasCacheStorage()) {
    const cache = await window.caches.open(NEURAL_CACHE_NAME)
    const cached = await cache.match(model.url)
    if (cached) {
      return cached.arrayBuffer()
    }
  }
  const response = await fetch(model.url, {
    mode: model.hostedOnSite ? 'same-origin' : 'cors',
  })
  if (!response.ok) {
    throw new Error(`Falha ao carregar ${model.name} (HTTP ${response.status})`)
  }
  if (hasCacheStorage()) {
    try {
      const cache = await window.caches.open(NEURAL_CACHE_NAME)
      await cache.put(model.url, response.clone())
    } catch {
      // Ignore cache quota or transient put errors
    }
  }
  return response.arrayBuffer()
}
