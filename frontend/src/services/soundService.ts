export type ChessSoundKind =
  | 'move'
  | 'capture'
  | 'castle'
  | 'check'
  | 'checkmate'
  | 'victory'
  | 'defeat'
  | 'restart'
  | 'error'

type BufferKey = 'move' | 'capture' | 'error' | 'victory' | 'defeat' | 'restart'

const SOUND_URLS: Record<BufferKey, string> = {
  move: '/sounds/Move.mp3',
  capture: '/sounds/Capture.mp3',
  error: '/sounds/Error.mp3',
  victory: '/sounds/Victory.mp3',
  defeat: '/sounds/Defeat.mp3',
  restart: '/sounds/Restart.mp3',
}

const ALL_KEYS: BufferKey[] = ['move', 'capture', 'error', 'restart', 'victory', 'defeat']

let soundEnabled = true
let audioCtx: AudioContext | null = null
const rawBytesCache = new Map<BufferKey, ArrayBuffer>()
const inFlightRawBytes = new Map<BufferKey, Promise<ArrayBuffer | null>>()
const bufferCache = new Map<BufferKey, AudioBuffer>()
const inFlightBuffers = new Map<BufferKey, Promise<AudioBuffer | null>>()

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled
}

export function isSoundEnabled(): boolean {
  return soundEnabled
}

export function classifyMoveSound(
  move: { san: string; captured?: string; flags?: string },
  isCheckmate: boolean,
  isCheck: boolean,
): Exclude<ChessSoundKind, 'error'> {
  if (isCheckmate || move.san.endsWith('#')) {
    return 'checkmate'
  }
  if (isCheck || move.san.includes('+')) {
    return 'check'
  }
  const flags = move.flags ?? ''
  if (flags.includes('k') || flags.includes('q') || move.san.startsWith('O-O')) {
    return 'castle'
  }
  if (move.captured || flags.includes('c') || flags.includes('e') || move.san.includes('x')) {
    return 'capture'
  }
  return 'move'
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null
  }
  if (audioCtx) {
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => undefined)
    }
    return audioCtx
  }
  const Ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) {
    return null
  }
  try {
    audioCtx = new Ctor()
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => undefined)
    }
    return audioCtx
  } catch {
    return null
  }
}

function fetchRawBytes(key: BufferKey): Promise<ArrayBuffer | null> {
  const cached = rawBytesCache.get(key)
  if (cached) {
    return Promise.resolve(cached)
  }
  const existing = inFlightRawBytes.get(key)
  if (existing) {
    return existing
  }
  if (typeof fetch !== 'function') {
    return Promise.resolve(null)
  }

  const task = (async (): Promise<ArrayBuffer | null> => {
    try {
      const response = await fetch(SOUND_URLS[key])
      if (!response.ok) {
        return null
      }
      const raw = await response.arrayBuffer()
      rawBytesCache.set(key, raw)
      return raw
    } catch {
      return null
    } finally {
      inFlightRawBytes.delete(key)
    }
  })()

  inFlightRawBytes.set(key, task)
  return task
}

function loadBuffer(
  decoder: Pick<BaseAudioContext, 'decodeAudioData'>,
  key: BufferKey,
): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(key)
  if (cached) {
    return Promise.resolve(cached)
  }
  const existing = inFlightBuffers.get(key)
  if (existing) {
    return existing
  }

  const task = (async (): Promise<AudioBuffer | null> => {
    try {
      const raw = await fetchRawBytes(key)
      if (!raw) {
        return null
      }
      // Clone slice because Web Audio decodeAudioData detaches its input ArrayBuffer
      const decoded = await decoder.decodeAudioData(raw.slice(0))
      bufferCache.set(key, decoded)
      return decoded
    } catch {
      return null
    } finally {
      inFlightBuffers.delete(key)
    }
  })()

  inFlightBuffers.set(key, task)
  return task
}

/**
 * Prefetch and pre-decode sound assets before the first move so first-move audio
 * plays synchronously without fetch/decode latency or browser autoplay warnings.
 */
export function warmupSounds(): void {
  if (typeof window === 'undefined') {
    return
  }
  const OfflineCtor = (
    window as Window & { OfflineAudioContext?: typeof OfflineAudioContext }
  ).OfflineAudioContext

  if (OfflineCtor) {
    try {
      const offline = new OfflineCtor(1, 1, 44_100)
      for (const key of ALL_KEYS) {
        void loadBuffer(offline, key)
      }
      return
    } catch {
      // Fall through to byte prefetch
    }
  }

  for (const key of ALL_KEYS) {
    void fetchRawBytes(key)
  }
}

export function preloadSounds(): void {
  const ctx = getAudioContext()
  if (!ctx) {
    return
  }
  for (const key of ALL_KEYS) {
    void loadBuffer(ctx, key)
  }
}

export function unlockAudio(): void {
  const ctx = getAudioContext()
  if (!ctx) {
    return
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined)
  }
  preloadSounds()
}

function playBuffer(
  ctx: AudioContext,
  buffer: AudioBuffer,
  delaySeconds = 0,
  playbackRate = 1,
  gainValue = 0.85,
): void {
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = playbackRate
  const gain = ctx.createGain()
  gain.gain.value = gainValue
  source.connect(gain)
  gain.connect(ctx.destination)
  source.start(ctx.currentTime + delaySeconds)
}

function playTone(
  ctx: AudioContext,
  freq: number,
  durationSec: number,
  gainValue: number,
  delaySeconds = 0,
  type: OscillatorType = 'triangle',
  endFreq?: number,
): void {
  const start = ctx.currentTime + delaySeconds
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, start)
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, start + durationSec)
  }
  gain.gain.setValueAtTime(Math.max(0.001, gainValue), start)
  gain.gain.exponentialRampToValueAtTime(0.0008, start + durationSec)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(start)
  osc.stop(start + durationSec + 0.02)
}

function dispatchSound(
  ctx: AudioContext,
  kind: ChessSoundKind,
  baseBuf: AudioBuffer | null,
): void {
  if (kind === 'error') {
    if (baseBuf) {
      playBuffer(ctx, baseBuf, 0, 1, 0.75)
    } else {
      playTone(ctx, 210, 0.14, 0.16, 0, 'sawtooth', 150)
    }
    return
  }

  if (kind === 'move') {
    if (baseBuf) {
      playBuffer(ctx, baseBuf, 0, 1, 0.85)
    } else {
      playTone(ctx, 260, 0.06, 0.18, 0, 'triangle', 140)
    }
    return
  }

  if (kind === 'capture') {
    if (baseBuf) {
      playBuffer(ctx, baseBuf, 0, 1, 0.9)
    } else {
      playTone(ctx, 320, 0.09, 0.24, 0, 'triangle', 110)
    }
    return
  }

  if (kind === 'castle') {
    if (baseBuf) {
      playBuffer(ctx, baseBuf, 0, 1, 0.85)
      playBuffer(ctx, baseBuf, 0.095, 1.08, 0.82)
    } else {
      playTone(ctx, 260, 0.06, 0.18, 0, 'triangle', 140)
      playTone(ctx, 285, 0.06, 0.18, 0.095, 'triangle', 155)
    }
    return
  }

  if (kind === 'check') {
    if (baseBuf) {
      playBuffer(ctx, baseBuf, 0, 1, 0.8)
    } else {
      playTone(ctx, 280, 0.07, 0.18, 0, 'triangle', 140)
    }
    playTone(ctx, 880, 0.14, 0.12, 0.02, 'sine', 660)
    return
  }

  if (kind === 'victory') {
    if (baseBuf) {
      playBuffer(ctx, baseBuf, 0, 1, 0.9)
    } else {
      playTone(ctx, 523.25, 0.45, 0.14, 0.02, 'triangle')
      playTone(ctx, 659.25, 0.45, 0.12, 0.08, 'triangle')
      playTone(ctx, 783.99, 0.5, 0.14, 0.14, 'sine')
    }
    return
  }

  if (kind === 'defeat') {
    if (baseBuf) {
      playBuffer(ctx, baseBuf, 0, 1, 0.9)
    } else {
      playTone(ctx, 311.13, 0.35, 0.15, 0.02, 'sawtooth', 196)
      playTone(ctx, 220, 0.45, 0.14, 0.18, 'triangle', 130)
    }
    return
  }

  if (kind === 'restart') {
    if (baseBuf) {
      playBuffer(ctx, baseBuf, 0, 1, 0.85)
    } else {
      playTone(ctx, 392, 0.12, 0.14, 0.01, 'triangle', 523.25)
    }
    return
  }

  if (kind === 'checkmate') {
    if (baseBuf) {
      playBuffer(ctx, baseBuf, 0, 1, 0.85)
    } else {
      playTone(ctx, 300, 0.08, 0.2, 0, 'triangle', 130)
    }
    playTone(ctx, 523.25, 0.45, 0.12, 0.03, 'triangle')
    playTone(ctx, 659.25, 0.45, 0.1, 0.09, 'triangle')
    playTone(ctx, 783.99, 0.5, 0.12, 0.15, 'sine')
  }
}

export function playChessSound(
  kind: ChessSoundKind,
  options?: { isCapture?: boolean },
): void {
  if (!soundEnabled) {
    return
  }
  const ctx = getAudioContext()
  if (!ctx) {
    return
  }

  const bufferKey: BufferKey =
    kind === 'error'
      ? 'error'
      : kind === 'victory'
        ? 'victory'
        : kind === 'defeat'
          ? 'defeat'
          : kind === 'restart'
            ? 'restart'
            : kind === 'capture' || options?.isCapture
              ? 'capture'
              : 'move'

  const cached = bufferCache.get(bufferKey)
  if (cached) {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined)
    }
    dispatchSound(ctx, kind, cached)
    return
  }

  void (async () => {
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => undefined)
    }
    const buf = await loadBuffer(ctx, bufferKey)
    dispatchSound(ctx, kind, buf)
  })()
}
