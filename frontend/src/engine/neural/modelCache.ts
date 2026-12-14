import type { DownloadProgress } from '../stockfishCache'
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

export async function downloadAndCacheNeuralModel(
  model: NeuralModelSpec,
  onProgress?: (progress: DownloadProgress) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(model.url, { mode: 'cors', signal })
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

export async function loadCachedNeuralModelBuffer(model: NeuralModelSpec): Promise<ArrayBuffer> {
  if (hasCacheStorage()) {
    const cache = await window.caches.open(NEURAL_CACHE_NAME)
    const cached = await cache.match(model.url)
    if (cached) {
      return cached.arrayBuffer()
    }
  }
  const response = await fetch(model.url, { mode: 'cors' })
  if (!response.ok) {
    throw new Error(`Falha ao carregar ${model.name} (HTTP ${response.status})`)
  }
  return response.arrayBuffer()
}
