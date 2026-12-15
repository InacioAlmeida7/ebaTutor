import { Chess } from 'chess.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  classifyMoveSound,
  isSoundEnabled,
  playChessSound,
  setSoundEnabled,
  unlockAudio,
} from '../src/services/soundService'

describe('Chess sound classification & toggle', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    setSoundEnabled(true)
  })

  it('classifies regular moves, captures, castles, checks, and checkmate accurately', () => {
    const chess = new Chess()
    const m1 = chess.move('e4')!
    expect(classifyMoveSound(m1, chess.isCheckmate(), chess.inCheck())).toBe('move')

    chess.move('e5')
    chess.move('Nf3')
    chess.move('Nc6')
    chess.move('Bb5')
    chess.move('a6')
    const capture = chess.move('Bxc6')!
    expect(classifyMoveSound(capture, chess.isCheckmate(), chess.inCheck())).toBe('capture')
  })

  it('classifies kingside and queenside castling as castle', () => {
    const kCastleBoard = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')
    const oo = kCastleBoard.move('O-O')!
    expect(classifyMoveSound(oo, kCastleBoard.isCheckmate(), kCastleBoard.inCheck())).toBe('castle')

    const ooo = kCastleBoard.move('O-O-O')!
    expect(classifyMoveSound(ooo, kCastleBoard.isCheckmate(), kCastleBoard.inCheck())).toBe(
      'castle',
    )
  })

  it('prioritizes check and checkmate over capture or castling', () => {
    const checkBoard = new Chess('4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1')
    const qCheck = checkBoard.move('Qe7+')!
    expect(classifyMoveSound(qCheck, checkBoard.isCheckmate(), checkBoard.inCheck())).toBe('check')

    const mateBoard = new Chess('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4')
    const mateMove = mateBoard.move('Qxf7#')!
    expect(classifyMoveSound(mateMove, mateBoard.isCheckmate(), mateBoard.inCheck())).toBe(
      'checkmate',
    )
  })

  it('toggles global sound state cleanly and safely no-ops in non-browser environments', () => {
    setSoundEnabled(false)
    expect(isSoundEnabled()).toBe(false)
    expect(() => unlockAudio()).not.toThrow()
    expect(() => playChessSound('move')).not.toThrow()

    setSoundEnabled(true)
    expect(isSoundEnabled()).toBe(true)
    for (const kind of ['move', 'capture', 'castle', 'check', 'checkmate', 'error'] as const) {
      expect(() => playChessSound(kind, { isCapture: kind === 'capture' })).not.toThrow()
    }
  })

  it('preloads on unlockAudio and plays move/capture buffers synchronously when ready', async () => {
    const playedSources: Array<{ buffer: unknown; rate: number }> = []

    class FakeAudioContext {
      state: AudioContextState = 'running'
      currentTime = 1
      destination = {}
      resume = vi.fn(async () => {
        this.state = 'running'
      })
      decodeAudioData = vi.fn(async (buf: ArrayBuffer) => ({ byteLength: buf.byteLength }))
      createBufferSource = vi.fn(() => {
        const src = {
          buffer: null as unknown,
          playbackRate: { value: 1 },
          connect: vi.fn(),
          start: vi.fn(() => {
            playedSources.push({ buffer: src.buffer, rate: src.playbackRate.value })
          }),
        }
        return src
      })
      createGain = vi.fn(() => ({
        gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
      }))
      createOscillator = vi.fn(() => ({
        type: 'triangle',
        frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }))
    }

    vi.stubGlobal('window', { AudioContext: FakeAudioContext })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: true,
        arrayBuffer: async () =>
          new ArrayBuffer(
            url.includes('Defeat')
              ? 39141
              : url.includes('Restart')
                ? 35181
                : url.includes('Victory')
                  ? 36813
                  : url.includes('Capture')
                    ? 3432
                    : url.includes('Error')
                      ? 1689
                      : 2547,
          ),
      })),
    )

    unlockAudio()
    await new Promise((r) => setTimeout(r, 15))

    playChessSound('move')
    playChessSound('capture', { isCapture: true })
    playChessSound('victory')
    playChessSound('defeat')
    playChessSound('restart')

    expect(playedSources).toHaveLength(5)
    expect((playedSources[0].buffer as { byteLength: number }).byteLength).toBe(2547)
    expect((playedSources[1].buffer as { byteLength: number }).byteLength).toBe(3432)
    expect((playedSources[2].buffer as { byteLength: number }).byteLength).toBe(36813)
    expect((playedSources[3].buffer as { byteLength: number }).byteLength).toBe(39141)
    expect((playedSources[4].buffer as { byteLength: number }).byteLength).toBe(35181)

    // Subsequent buffered move sound dispatches immediately with zero async delay
    const countBefore = playedSources.length
    playChessSound('move')
    expect(playedSources.length).toBe(countBefore + 1)
  })
})
