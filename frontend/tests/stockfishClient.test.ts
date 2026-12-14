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
})
