import {
  STOCKFISH_CACHED_FLAG_KEY,
  STOCKFISH_CACHE_NAME,
  STOCKFISH_JS_URL,
  STOCKFISH_TOTAL_BYTES,
  STOCKFISH_WASM_URL,
} from './stockfishConfig'

export interface DownloadProgress {
  loaded: number
  total: number
  percent: number
}

function hasCacheStorage(): boolean {
  return typeof window !== 'undefined' && 'caches' in window
}

export async function isStockfishCached(): Promise<boolean> {
  if (typeof window === 'undefined') {
    return false
  }
  if (!hasCacheStorage()) {
    return false
  }
  try {
    const cache = await window.caches.open(STOCKFISH_CACHE_NAME)
    const [jsMatch, wasmMatch] = await Promise.all([
      cache.match(STOCKFISH_JS_URL),
      cache.match(STOCKFISH_WASM_URL),
    ])
    return Boolean(jsMatch && wasmMatch)
  } catch {
    return false
  }
}

async function fetchBufferWithProgress(
  url: string,
  onBytes: (chunkBytes: number, contentLength: number | null) => void,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const response = await fetch(url, { cache: 'no-cache', signal })
  if (!response.ok) {
    throw new Error(`Falha ao baixar ${url} (${response.status})`)
  }
  const lengthHeader = response.headers.get('content-length')
  const contentLength = lengthHeader ? Number(lengthHeader) : null

  if (!response.body) {
    const buf = await response.arrayBuffer()
    onBytes(buf.byteLength, contentLength)
    return buf
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let received = 0

  while (true) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    if (value) {
      chunks.push(value)
      received += value.byteLength
      onBytes(value.byteLength, contentLength)
    }
  }

  const merged = new Uint8Array(received)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return merged.buffer
}

export async function downloadAndCacheStockfish(
  onProgress?: (progress: DownloadProgress) => void,
  signal?: AbortSignal,
): Promise<void> {
  let loaded = 0
  let knownTotal = STOCKFISH_TOTAL_BYTES

  const report = (delta: number, headerLen: number | null) => {
    loaded += delta
    if (headerLen && loaded > knownTotal) {
      knownTotal = loaded
    }
    const total = Math.max(knownTotal, loaded)
    onProgress?.({
      loaded,
      total,
      percent: Math.min(100, Math.round((loaded / total) * 100)),
    })
  }

  const [jsBuffer, wasmBuffer] = await Promise.all([
    fetchBufferWithProgress(STOCKFISH_JS_URL, report, signal),
    fetchBufferWithProgress(STOCKFISH_WASM_URL, report, signal),
  ])

  if (hasCacheStorage()) {
    const cache = await window.caches.open(STOCKFISH_CACHE_NAME)
    await Promise.all([
      cache.put(
        STOCKFISH_JS_URL,
        new Response(jsBuffer, {
          status: 200,
          headers: { 'Content-Type': 'text/javascript; charset=utf-8' },
        }),
      ),
      cache.put(
        STOCKFISH_WASM_URL,
        new Response(wasmBuffer, {
          status: 200,
          headers: { 'Content-Type': 'application/wasm' },
        }),
      ),
    ])
    try {
      window.localStorage?.setItem(STOCKFISH_CACHED_FLAG_KEY, '1')
    } catch {
      // Ignore storage failures
    }
  }

  const finalTotal = jsBuffer.byteLength + wasmBuffer.byteLength
  onProgress?.({ loaded: finalTotal, total: finalTotal, percent: 100 })
}

export async function createCachedStockfishWorker(): Promise<{
  worker: Worker
  revoke: () => void
}> {
  if (hasCacheStorage()) {
    try {
      const cache = await window.caches.open(STOCKFISH_CACHE_NAME)
      const [jsResponse, wasmResponse] = await Promise.all([
        cache.match(STOCKFISH_JS_URL),
        cache.match(STOCKFISH_WASM_URL),
      ])

      if (jsResponse && wasmResponse) {
        const [jsBuffer, wasmBuffer] = await Promise.all([
          jsResponse.arrayBuffer(),
          wasmResponse.arrayBuffer(),
        ])
        const jsBlobUrl = URL.createObjectURL(
          new Blob([jsBuffer], { type: 'text/javascript' }),
        )
        const wasmBlobUrl = URL.createObjectURL(
          new Blob([wasmBuffer], { type: 'application/wasm' }),
        )
        const revoke = () => {
          URL.revokeObjectURL(jsBlobUrl)
          URL.revokeObjectURL(wasmBlobUrl)
        }
        try {
          const worker = new Worker(`${jsBlobUrl}#${encodeURIComponent(wasmBlobUrl)}`)
          return { worker, revoke }
        } catch (err) {
          revoke()
          throw err
        }
      }
    } catch {
      // Fall back to direct static worker URL
    }
  }

  const worker = new Worker(STOCKFISH_JS_URL)
  return {
    worker,
    revoke: () => {},
  }
}
