import { describe, expect, it } from 'vitest'
import { StockfishClient } from '../src/engine/stockfishClient'

class FakeWorker {
  onmessage: ((ev: MessageEvent<unknown>) => void) | null = null
  onerror: ((ev: Event) => void) | null = null
  sent: string[] = []
  terminated = false
  private responder: (cmd: string, worker: FakeWorker) => void

  constructor(responder: (cmd: string, worker: FakeWorker) => void) {
    this.responder = responder
  }

  postMessage(cmd: string): void {
    this.sent.push(cmd)
    this.responder(cmd, this)
  }

  emit(line: string): void {
    this.onmessage?.({ data: line } as MessageEvent<unknown>)
  }

  terminate(): void {
    this.terminated = true
  }
}

describe('StockfishClient command & race safety', () => {
  it('boots cleanly and skips redundant stop/isready when idle', async () => {
    let fake: FakeWorker | null = null
    const client = new StockfishClient(async () => {
      fake = new FakeWorker((cmd, w) => {
        if (cmd === 'uci') queueMicrotask(() => w.emit('uciok'))
        if (cmd === 'isready') queueMicrotask(() => w.emit('readyok'))
        if (cmd.startsWith('go ')) queueMicrotask(() => w.emit('bestmove e2e4'))
      })
      return { worker: fake as unknown as Worker, revoke: () => {} }
    })

    const move = await client.getBestMove(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      1500,
    )
    expect(move).toBe('e2e4')
    expect(fake!.sent).not.toContain('stop')
    client.dispose()
  })

  it('recovers from init failure so subsequent init can retry', async () => {
    let attempt = 0
    let revoked = false
    const client = new StockfishClient(async () => {
      attempt += 1
      if (attempt === 1) {
        const broken = new FakeWorker((cmd, w) => {
          if (cmd === 'uci') {
            queueMicrotask(() => w.onerror?.(new Event('error')))
          }
        })
        return {
          worker: broken as unknown as Worker,
          revoke: () => {
            revoked = true
          },
        }
      }
      const ok = new FakeWorker((cmd, w) => {
        if (cmd === 'uci') queueMicrotask(() => w.emit('uciok'))
        if (cmd === 'isready') queueMicrotask(() => w.emit('readyok'))
      })
      return { worker: ok as unknown as Worker, revoke: () => {} }
    })

    await expect(client.init()).rejects.toThrow()
    expect(revoked).toBe(true)

    await expect(client.init()).resolves.toBeUndefined()
    expect(attempt).toBe(2)
    client.dispose()
  })

  it('cancels stale search cleanly when stopSearch or dispose is called', async () => {
    let fake: FakeWorker | null = null
    const client = new StockfishClient(async () => {
      fake = new FakeWorker((cmd, w) => {
        if (cmd === 'uci') queueMicrotask(() => w.emit('uciok'))
        if (cmd === 'isready') queueMicrotask(() => w.emit('readyok'))
        if (cmd === 'stop') queueMicrotask(() => w.emit('bestmove a2a3'))
      })
      return { worker: fake as unknown as Worker, revoke: () => {} }
    })

    const pending = client.getBestMove(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      1400,
    )
    // Wait until search command is posted
    await new Promise((r) => setTimeout(r, 15))
    client.stopSearch()

    const result = await pending
    expect(result).toBeNull()

    client.dispose()
    expect(fake!.terminated).toBe(true)
  })

  it('streams MultiPV analysis lines in analyzePosition and resets MultiPV to 1 in evaluatePosition', async () => {
    let fake: FakeWorker | null = null
    const client = new StockfishClient(async () => {
      fake = new FakeWorker((cmd, w) => {
        if (cmd === 'uci') queueMicrotask(() => w.emit('uciok'))
        if (cmd === 'isready') queueMicrotask(() => w.emit('readyok'))
        if (cmd.startsWith('go ')) {
          queueMicrotask(() => {
            if (w.sent.some((c) => c === 'setoption name MultiPV value 2') && !w.sent.includes('setoption name MultiPV value 1')) {
              w.emit('info depth 8 multipv 1 score cp -30 pv e7e5 g1f3')
              w.emit('info depth 8 multipv 2 score cp -50 pv c7c5 g1f3')
              w.emit('bestmove e7e5 ponder g1f3')
            } else {
              w.emit('info depth 10 score cp 42 pv e2e4')
              w.emit('bestmove e2e4')
            }
          })
        }
      })
      return { worker: fake as unknown as Worker, revoke: () => {} }
    })

    const updates: number[] = []
    const blackFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    const multi = await client.analyzePosition(blackFen, {
      multiPv: 2,
      depth: 8,
      onUpdate: (snap) => updates.push(snap.lines.length),
    })

    expect(multi).not.toBeNull()
    expect(updates).toEqual([1, 2])
    expect(multi!.lines).toHaveLength(2)
    // Flip from Black STM (-30 -> +30 for White, -50 -> +50 for White)
    expect(multi!.lines[0].scoreCp).toBe(30)
    expect(multi!.lines[0].pvUci).toEqual(['e7e5', 'g1f3'])
    expect(multi!.lines[1].scoreCp).toBe(50)
    expect(fake!.sent).toContain('setoption name MultiPV value 2')

    const single = await client.evaluatePosition(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      { depth: 10 },
    )
    expect(single?.scoreCp).toBe(42)
    expect(fake!.sent).toContain('setoption name MultiPV value 1')
    client.dispose()
  })
})
