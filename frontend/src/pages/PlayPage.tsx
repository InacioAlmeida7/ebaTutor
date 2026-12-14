import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import type { Key } from 'chessground/types'
import { ChessBoard, type PendingPromotion } from '../components/ChessBoard'
import {
  AlertCircleIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  FlagIcon,
  PlayIcon,
  RefreshCwIcon,
  RotateCcwIcon,
} from '../components/Icons'
import { StockfishDialog } from '../components/StockfishDialog'
import { OPENINGS } from '../data/openings'
import type { PlayerColor } from '../data/openings/types'
import { isStockfishCached } from '../engine/stockfishCache'
import { StockfishClient } from '../engine/stockfishClient'
import {
  getRemainingEngineDelayMs,
  getStrengthDescription,
  RATING_PRESETS,
  STOCKFISH_TOTAL_BYTES,
} from '../engine/stockfishConfig'
import {
  applyUciMove,
  createGameFromOpening,
  exportCleanPgn,
  formatMovePairs,
  getGameStatus,
  getLegalDests,
  isPromotionMove,
  type PromotionPiece,
} from '../services/chessHelpers'
import type { UserProgress } from '../services/progressService'
import { classifyMoveSound, playChessSound, preloadSounds } from '../services/soundService'

interface PlayPageProps {
  progress: UserProgress
  onUpdateProgress: (next: UserProgress) => void
}

function resolveColor(choice: 'white' | 'black' | 'random'): PlayerColor {
  if (choice === 'random') {
    return Math.random() < 0.5 ? 'white' : 'black'
  }
  return choice
}

export function PlayPage({ progress, onUpdateProgress }: PlayPageProps) {
  const [rating, setRating] = useState<number>(progress.enginePreferences.rating)
  const [colorChoice, setColorChoice] = useState<'white' | 'black' | 'random'>(
    progress.enginePreferences.color,
  )
  const [openingChoice, setOpeningChoice] = useState<string>(
    progress.enginePreferences.openingId,
  )

  const [isCached, setIsCached] = useState<boolean | null>(null)
  const [downloadDialogOpen, setDownloadDialogOpen] = useState<boolean>(false)
  const [pendingStartAfterDownload, setPendingStartAfterDownload] = useState<boolean>(false)

  const [playerColor, setPlayerColor] = useState<PlayerColor>('white')
  const [gameStarted, setGameStarted] = useState<boolean>(false)
  const [minUndoablePly, setMinUndoablePly] = useState<number>(0)
  const [history, setHistory] = useState<string[]>([])
  const [lastMove, setLastMove] = useState<[Key, Key] | undefined>(undefined)
  const [resignedBy, setResignedBy] = useState<PlayerColor | null>(null)
  const [engineThinking, setEngineThinking] = useState<boolean>(false)
  const [engineError, setEngineError] = useState<string | null>(null)
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null)
  const [boardSyncNonce, setBoardSyncNonce] = useState<number>(0)
  const [copiedPgn, setCopiedPgn] = useState<boolean>(false)

  const chessRef = useRef<Chess>(new Chess())
  const gameIdRef = useRef<number>(0)
  const stockfishRef = useRef<StockfishClient | null>(null)
  const ratingRef = useRef<number>(rating)
  const copyTimerRef = useRef<number | null>(null)
  const engineDelayTimerRef = useRef<number | null>(null)

  const clearEngineDelay = useCallback(() => {
    if (engineDelayTimerRef.current !== null) {
      window.clearTimeout(engineDelayTimerRef.current)
      engineDelayTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    ratingRef.current = rating
  }, [rating])

  useEffect(() => {
    let active = true
    isStockfishCached().then((cached) => {
      if (active) {
        setIsCached(cached)
      }
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    return () => {
      clearEngineDelay()
      stockfishRef.current?.dispose()
      stockfishRef.current = null
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [clearEngineDelay])

  function persistPrefs(
    nextRating: number,
    nextColor: 'white' | 'black' | 'random',
    nextOpeningId: string,
  ) {
    onUpdateProgress({
      ...progress,
      enginePreferences: {
        rating: nextRating,
        color: nextColor,
        openingId: nextOpeningId,
      },
    })
  }

  function getOrCreateClient(): StockfishClient {
    if (!stockfishRef.current) {
      stockfishRef.current = new StockfishClient()
    }
    return stockfishRef.current
  }

  const syncFromChess = useCallback((nextLastMove?: [Key, Key]) => {
    setHistory(chessRef.current.history())
    setLastMove(nextLastMove)
  }, [])

  const requestEngineMove = useCallback(
    async (expectedGameId: number, expectedPly: number, currentFen: string) => {
      clearEngineDelay()
      setEngineError(null)
      setEngineThinking(true)
      const startedAt = performance.now()
      try {
        const client = getOrCreateClient()
        const uci = await client.getBestMove(currentFen, ratingRef.current)
        if (
          gameIdRef.current !== expectedGameId ||
          chessRef.current.history().length !== expectedPly
        ) {
          return
        }
        if (!uci) {
          setEngineThinking(false)
          return
        }

        const remainingMs = getRemainingEngineDelayMs(performance.now() - startedAt)
        if (remainingMs > 0) {
          await new Promise<void>((resolve) => {
            engineDelayTimerRef.current = window.setTimeout(() => {
              engineDelayTimerRef.current = null
              resolve()
            }, remainingMs)
          })
          if (
            gameIdRef.current !== expectedGameId ||
            chessRef.current.history().length !== expectedPly
          ) {
            return
          }
        }

        const applied = applyUciMove(chessRef.current, uci)
        if (!applied) {
          setEngineError('A engine retornou um lance inválido.')
          setEngineThinking(false)
          return
        }
        playChessSound(
          classifyMoveSound(
            applied,
            chessRef.current.isCheckmate(),
            chessRef.current.inCheck(),
          ),
          { isCapture: Boolean(applied.captured) },
        )
        syncFromChess([applied.from, applied.to])
        setEngineThinking(false)
      } catch (err) {
        if (gameIdRef.current !== expectedGameId) {
          return
        }
        setEngineThinking(false)
        setEngineError(
          err instanceof Error ? err.message : 'Erro ao executar o Stockfish no navegador.',
        )
      }
    },
    [clearEngineDelay, syncFromChess],
  )

  const startNewGame = useCallback(async () => {
    preloadSounds()
    clearEngineDelay()
    setEngineError(null)
    setEngineThinking(false)
    setPendingPromotion(null)
    setResignedBy(null)
    setCopiedPgn(false)
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = null
    }

    const client = getOrCreateClient()
    client.stopSearch()

    const nextId = gameIdRef.current + 1
    gameIdRef.current = nextId

    const { chess, lastMove: openingLastMove } = createGameFromOpening(openingChoice)
    chessRef.current = chess

    const resolvedColor = resolveColor(colorChoice)
    const initialTurn: PlayerColor = chess.turn() === 'w' ? 'white' : 'black'
    const basePly = chess.history().length
    setMinUndoablePly(initialTurn !== resolvedColor ? basePly + 1 : basePly)
    setPlayerColor(resolvedColor)
    setGameStarted(true)
    syncFromChess(openingLastMove)

    await client.newGame().catch(() => undefined)
    if (gameIdRef.current !== nextId) {
      return
    }

    const status = getGameStatus(chess, null)
    if (!status.isOver && initialTurn !== resolvedColor) {
      void requestEngineMove(nextId, chess.history().length, chess.fen())
    }
  }, [clearEngineDelay, colorChoice, openingChoice, requestEngineMove, syncFromChess])

  function handleStartClick() {
    if (!isCached) {
      setPendingStartAfterDownload(true)
      setDownloadDialogOpen(true)
      return
    }
    void startNewGame()
  }

  function handleDownloaded() {
    setIsCached(true)
    if (pendingStartAfterDownload) {
      setPendingStartAfterDownload(false)
      void startNewGame()
    }
  }

  function commitPlayerMove(from: Key, to: Key, promotion?: PromotionPiece) {
    const chess = chessRef.current
    try {
      const move = chess.move(promotion ? { from, to, promotion } : { from, to })
      if (!move) {
        return
      }
      setPendingPromotion(null)
      playChessSound(
        classifyMoveSound(move, chess.isCheckmate(), chess.inCheck()),
        { isCapture: Boolean(move.captured) },
      )
      syncFromChess([move.from as Key, move.to as Key])

      const status = getGameStatus(chess, null)
      if (!status.isOver) {
        const currentId = gameIdRef.current
        const nextPly = chess.history().length
        void requestEngineMove(currentId, nextPly, chess.fen())
      }
    } catch {
      setPendingPromotion(null)
      setBoardSyncNonce((n) => n + 1)
    }
  }

  function handleBoardMove(from: Key, to: Key) {
    if (!gameStarted || engineThinking || resignedBy) {
      return
    }
    const chess = chessRef.current
    const currentTurn: PlayerColor = chess.turn() === 'w' ? 'white' : 'black'
    if (currentTurn !== playerColor) {
      return
    }
    if (isPromotionMove(chess, from, to)) {
      setPendingPromotion({ from, to, color: playerColor })
      return
    }
    commitPlayerMove(from, to)
  }

  function handleUndo() {
    if (!gameStarted || resignedBy) {
      return
    }
    const chess = chessRef.current
    if (chess.history().length <= minUndoablePly) {
      return
    }

    gameIdRef.current += 1
    clearEngineDelay()
    stockfishRef.current?.stopSearch()
    setPendingPromotion(null)
    setEngineError(null)

    if (engineThinking) {
      setEngineThinking(false)
      chess.undo()
    } else {
      chess.undo()
      const turnAfterOne: PlayerColor = chess.turn() === 'w' ? 'white' : 'black'
      if (turnAfterOne !== playerColor && chess.history().length > minUndoablePly) {
        chess.undo()
      }
    }

    const hist = chess.history({ verbose: true })
    const prev = hist[hist.length - 1]
    syncFromChess(prev ? [prev.from as Key, prev.to as Key] : undefined)
  }

  function handleResign() {
    if (!gameStarted || gameStatus.isOver) {
      return
    }
    gameIdRef.current += 1
    clearEngineDelay()
    stockfishRef.current?.stopSearch()
    setEngineThinking(false)
    setResignedBy(playerColor)
  }

  const derivedChess = useMemo(() => {
    const c = new Chess()
    for (const san of history) {
      c.move(san)
    }
    return c
  }, [history])

  const fen = derivedChess.fen()
  const isCheck = derivedChess.inCheck()
  const gameStatus = getGameStatus(derivedChess, resignedBy)

  const currentTurn: PlayerColor = derivedChess.turn() === 'w' ? 'white' : 'black'
  const legalDests = useMemo(
    () =>
      gameStarted && !gameStatus.isOver && !engineThinking
        ? getLegalDests(derivedChess)
        : new Map(),
    [derivedChess, gameStarted, gameStatus.isOver, engineThinking],
  )

  const movePairs = useMemo(() => formatMovePairs(history), [history])
  const movesBoxRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (movesBoxRef.current) {
      movesBoxRef.current.scrollTop = movesBoxRef.current.scrollHeight
    }
  }, [history.length])

  function getCurrentPgn(): string {
    const whiteName =
      playerColor === 'white' ? 'Você' : `Stockfish 19 (${rating})`
    const blackName =
      playerColor === 'black' ? 'Você' : `Stockfish 19 (${rating})`
    return exportCleanPgn(derivedChess, {
      white: whiteName,
      black: blackName,
      result: gameStatus.resultTag,
    })
  }

  async function handleCopyPgn() {
    try {
      await navigator.clipboard.writeText(getCurrentPgn())
      setCopiedPgn(true)
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null
        setCopiedPgn(false)
      }, 2000)
    } catch {
      // Clipboard blocked
    }
  }

  function handleDownloadPgn() {
    const pgn = getCurrentPgn()
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'ebatutor-partida.pgn'
    link.click()
    URL.revokeObjectURL(url)
  }

  const opponentColor: PlayerColor = playerColor === 'white' ? 'black' : 'white'
  const canMoveNow = gameStarted && !gameStatus.isOver && !engineThinking && currentTurn === playerColor
  const sizeMb = (STOCKFISH_TOTAL_BYTES / 1_000_000).toFixed(2).replace('.', ',')

  return (
    <section className="workspace-grid" aria-label="Jogar contra Stockfish">
      <div className="board-column">
        <div className="player-bar">
          <span className="player-name">
            <span className={`color-swatch ${opponentColor}`} aria-hidden="true" />
            Stockfish 19 <span className="mono">({rating})</span>
          </span>
          <span className="player-status">
            {engineThinking
              ? 'Pensando…'
              : gameStarted && !gameStatus.isOver && currentTurn === opponentColor
                ? 'Vez da engine'
                : 'Pronto'}
          </span>
        </div>

        <ChessBoard
          fen={fen}
          orientation={playerColor}
          turnColor={currentTurn}
          dests={legalDests}
          movableColor={canMoveNow ? playerColor : undefined}
          lastMove={lastMove}
          check={isCheck ? currentTurn : false}
          viewOnly={!canMoveNow}
          syncNonce={boardSyncNonce}
          onMove={handleBoardMove}
          pendingPromotion={pendingPromotion}
          onSelectPromotion={(piece) => {
            if (pendingPromotion) {
              commitPlayerMove(pendingPromotion.from, pendingPromotion.to, piece)
            }
          }}
          onCancelPromotion={() => {
            setPendingPromotion(null)
            setBoardSyncNonce((n) => n + 1)
          }}
        />

        <div className="player-bar">
          <span className="player-name">
            <span className={`color-swatch ${playerColor}`} aria-hidden="true" />
            Você
          </span>
          <span className="player-status">
            {!gameStarted
              ? 'Configure e inicie a partida'
              : gameStatus.isOver
                ? gameStatus.resultTag
                : canMoveNow
                  ? 'Sua vez'
                  : 'Aguarde'}
          </span>
        </div>
      </div>

      <div className="panel-column">
        {isCached === false && (
          <div className="notice notice-hint">
            <DownloadIcon className="notice-icon" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <span>
                O Stockfish 19 (~{sizeMb} MB) ainda não está no cache do navegador. Baixe uma vez
                para jogar offline.
              </span>
              <div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setPendingStartAfterDownload(false)
                    setDownloadDialogOpen(true)
                  }}
                >
                  <DownloadIcon size={15} />
                  Baixar Stockfish
                </button>
              </div>
            </div>
          </div>
        )}

        {engineError && (
          <div className="notice notice-error" role="alert">
            <AlertCircleIcon className="notice-icon" />
            <span>{engineError}</span>
          </div>
        )}

        {gameStarted && gameStatus.isOver && (
          <div className="notice notice-success" role="status">
            <CheckIcon className="notice-icon" />
            <div>
              <strong>Fim de partida ({gameStatus.resultTag})</strong>
              <div>{gameStatus.reasonLabel}</div>
            </div>
          </div>
        )}

        <div className="panel">
          <h1 className="section-heading" style={{ fontSize: '1.25rem' }}>
            Jogar contra Stockfish
          </h1>

          <div className="field-group">
            <label className="field-label" htmlFor="rating-slider">
              <span>Nível da engine</span>
              <span className="mono">{rating}</span>
            </label>
            <input
              id="rating-slider"
              className="range-input"
              type="range"
              min={800}
              max={3000}
              step={50}
              value={rating}
              onChange={(e) => {
                const next = Number(e.target.value)
                setRating(next)
                persistPrefs(next, colorChoice, openingChoice)
              }}
            />
            <span className="muted-text mono">{getStrengthDescription(rating)}</span>
            <div className="btn-row">
              {RATING_PRESETS.map((preset) => (
                <button
                  key={preset.rating}
                  type="button"
                  className="btn btn-sm"
                  aria-pressed={rating === preset.rating}
                  onClick={() => {
                    setRating(preset.rating)
                    persistPrefs(preset.rating, colorChoice, openingChoice)
                  }}
                >
                  {preset.rating}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <span className="field-label">Sua cor</span>
            <div className="segmented" role="group" aria-label="Escolher cor">
              {(
                [
                  { id: 'white', label: 'Brancas' },
                  { id: 'random', label: 'Aleatório' },
                  { id: 'black', label: 'Pretas' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="segmented-btn"
                  aria-pressed={colorChoice === opt.id}
                  onClick={() => {
                    setColorChoice(opt.id)
                    persistPrefs(rating, opt.id, openingChoice)
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="opening-select">
              Posição inicial
            </label>
            <select
              id="opening-select"
              className="select-input"
              value={openingChoice}
              onChange={(e) => {
                setOpeningChoice(e.target.value)
                persistPrefs(rating, colorChoice, e.target.value)
              }}
            >
              <option value="standard">Posição inicial padrão</option>
              {OPENINGS.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.name} (Linha 1)
                </option>
              ))}
            </select>
          </div>

          <button type="button" className="btn btn-primary" onClick={handleStartClick}>
            {gameStarted ? <RefreshCwIcon size={16} /> : <PlayIcon size={16} />}
            {gameStarted ? 'Nova partida' : 'Iniciar partida'}
          </button>
        </div>

        <div className="panel">
          <h2 className="panel-heading">Lances</h2>

          <div ref={movesBoxRef} className="moves-box" aria-label="Lista de lances">
            {movePairs.length === 0 ? (
              <p className="muted-text">Nenhum lance jogado ainda.</p>
            ) : (
              <div className="moves-grid mono">
                {movePairs.map((pair) => (
                  <div key={pair.moveNumber} style={{ display: 'contents' }}>
                    <span className="move-num">{pair.moveNumber}.</span>
                    <span>{pair.white}</span>
                    <span>{pair.black ?? ''}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="btn-row">
            <button
              type="button"
              className="btn btn-sm"
              disabled={!gameStarted || Boolean(resignedBy) || history.length <= minUndoablePly}
              onClick={handleUndo}
            >
              <RotateCcwIcon size={15} />
              Desfazer
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!gameStarted || gameStatus.isOver}
              onClick={handleResign}
            >
              <FlagIcon size={15} />
              Desistir
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={history.length === 0}
              onClick={handleCopyPgn}
            >
              {copiedPgn ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
              {copiedPgn ? 'PGN copiado' : 'Copiar PGN'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={history.length === 0}
              onClick={handleDownloadPgn}
            >
              <DownloadIcon size={15} />
              Baixar PGN
            </button>
          </div>
        </div>
      </div>

      <StockfishDialog
        open={downloadDialogOpen}
        onClose={() => {
          setDownloadDialogOpen(false)
          setPendingStartAfterDownload(false)
        }}
        onDownloaded={handleDownloaded}
      />
    </section>
  )
}
