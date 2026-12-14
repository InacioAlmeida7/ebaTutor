import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import type { Key } from 'chessground/types'
import { ChessBoard, type PendingPromotion } from '../components/ChessBoard'
import { EngineDownloadDialog } from '../components/EngineDownloadDialog'
import {
  AlertCircleIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  FlagIcon,
  PlayIcon,
  RefreshCwIcon,
  RotateCcwIcon,
} from '../components/Icons'
import { OPENINGS } from '../data/openings'
import type { PlayerColor } from '../data/openings/types'
import {
  downloadAndCacheNeuralModel,
  isNeuralModelCached,
} from '../engine/neural/modelCache'
import {
  getLc0Model,
  getMaiaModel,
  LC0_MODELS,
  MAIA_RATINGS,
  type EngineKind,
  type Lc0ModelId,
  type NeuralModelSpec,
} from '../engine/neural/models'
import { NeuralEngineClient } from '../engine/neural/neuralClient'
import { downloadAndCacheStockfish, isStockfishCached } from '../engine/stockfishCache'
import { StockfishClient } from '../engine/stockfishClient'
import {
  getRemainingEngineDelayMs,
  getStrengthDescription,
  RATING_PRESETS,
  STOCKFISH_TOTAL_BYTES,
} from '../engine/stockfishConfig'
import {
  applyUciMove,
  buildPositionAtPly,
  createGameFromOpening,
  exportCleanPgn,
  formatMovePairs,
  getCapturedMaterial,
  getGameStatus,
  getLegalDests,
  isPromotionMove,
  type CapturablePiece,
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

function buildFenHistory(history: string[]): string[] {
  const replay = new Chess()
  const fens: string[] = [replay.fen()]
  for (const san of history) {
    replay.move(san)
    fens.push(replay.fen())
  }
  return fens
}

function getUciLegalMoves(chess: Chess): string[] {
  return chess
    .moves({ verbose: true })
    .map((m) => `${m.from}${m.to}${m.promotion ?? ''}`)
}

function CapturedPiecesStrip({
  pieces,
  pieceColor,
  advantage,
}: {
  pieces: CapturablePiece[]
  pieceColor: PlayerColor
  advantage: number
}) {
  if (pieces.length === 0 && advantage === 0) {
    return null
  }
  const prefix = pieceColor === 'white' ? 'w' : 'b'
  return (
    <span className="captured-row" aria-label={`Peças capturadas (${pieces.length})`}>
      <span className="captured-pieces">
        {pieces.map((p, idx) => (
          <img
            key={`${p}-${idx}`}
            className="captured-piece"
            src={`/pieces/maestro/${prefix}${p.toUpperCase()}.svg`}
            alt={p}
          />
        ))}
      </span>
      {advantage > 0 && <span className="material-adv mono">+{advantage}</span>}
    </span>
  )
}

export function PlayPage({ progress, onUpdateProgress }: PlayPageProps) {
  const [engineId, setEngineId] = useState<EngineKind>(progress.enginePreferences.engineId)
  const [rating, setRating] = useState<number>(progress.enginePreferences.rating)
  const [maiaRating, setMaiaRating] = useState<number>(progress.enginePreferences.maiaRating)
  const [lc0ModelId, setLc0ModelId] = useState<Lc0ModelId>(progress.enginePreferences.lc0ModelId)
  const [colorChoice, setColorChoice] = useState<'white' | 'black' | 'random'>(
    progress.enginePreferences.color,
  )
  const [openingChoice, setOpeningChoice] = useState<string>(
    progress.enginePreferences.openingId,
  )

  const [cachedStatus, setCachedStatus] = useState<{
    key: string
    cached: boolean
  } | null>(null)
  const [downloadDialogOpen, setDownloadDialogOpen] = useState<boolean>(false)
  const [pendingStartAfterDownload, setPendingStartAfterDownload] = useState<boolean>(false)

  const [playerColor, setPlayerColor] = useState<PlayerColor>('white')
  const [gameStarted, setGameStarted] = useState<boolean>(false)
  const [minUndoablePly, setMinUndoablePly] = useState<number>(0)
  const [history, setHistory] = useState<string[]>([])
  const [viewPly, setViewPly] = useState<number | null>(null)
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
  const neuralRef = useRef<NeuralEngineClient | null>(null)
  const copyTimerRef = useRef<number | null>(null)
  const engineDelayTimerRef = useRef<number | null>(null)

  const activeNeuralModel: NeuralModelSpec = useMemo(
    () => (engineId === 'maia' ? getMaiaModel(maiaRating) : getLc0Model(lc0ModelId)),
    [engineId, maiaRating, lc0ModelId],
  )

  const activeCacheKey = engineId === 'stockfish' ? 'stockfish' : activeNeuralModel.id
  const isCached =
    cachedStatus && cachedStatus.key === activeCacheKey ? cachedStatus.cached : null

  const engineConfigRef = useRef({
    engineId,
    rating,
    activeNeuralModel,
  })

  useEffect(() => {
    engineConfigRef.current = {
      engineId,
      rating,
      activeNeuralModel,
    }
  }, [engineId, rating, activeNeuralModel])

  const clearEngineDelay = useCallback(() => {
    if (engineDelayTimerRef.current !== null) {
      window.clearTimeout(engineDelayTimerRef.current)
      engineDelayTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    let active = true
    const key = activeCacheKey
    const check =
      engineId === 'stockfish'
        ? isStockfishCached()
        : isNeuralModelCached(activeNeuralModel)
    check.then((cached) => {
      if (active) {
        setCachedStatus({ key, cached })
      }
    })
    return () => {
      active = false
    }
  }, [engineId, activeNeuralModel, activeCacheKey])

  useEffect(() => {
    return () => {
      clearEngineDelay()
      stockfishRef.current?.dispose()
      stockfishRef.current = null
      neuralRef.current?.dispose()
      neuralRef.current = null
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [clearEngineDelay])

  function persistPrefs(overrides: Partial<UserProgress['enginePreferences']>) {
    onUpdateProgress({
      ...progress,
      enginePreferences: {
        engineId,
        rating,
        maiaRating,
        lc0ModelId,
        color: colorChoice,
        openingId: openingChoice,
        ...overrides,
      },
    })
  }

  function getOrCreateStockfish(): StockfishClient {
    if (!stockfishRef.current) {
      stockfishRef.current = new StockfishClient()
    }
    return stockfishRef.current
  }

  function getOrCreateNeural(): NeuralEngineClient {
    if (!neuralRef.current) {
      neuralRef.current = new NeuralEngineClient()
    }
    return neuralRef.current
  }

  const syncFromChess = useCallback((nextLastMove?: [Key, Key]) => {
    setHistory(chessRef.current.history())
    setLastMove(nextLastMove)
    setViewPly(null)
  }, [])

  const requestEngineMove = useCallback(
    async (expectedGameId: number, expectedPly: number, currentFen: string) => {
      clearEngineDelay()
      setEngineError(null)
      setEngineThinking(true)
      const startedAt = performance.now()
      const snapshot = engineConfigRef.current

      try {
        let uci: string | null = null

        if (snapshot.engineId === 'stockfish') {
          const client = getOrCreateStockfish()
          uci = await client.getBestMove(currentFen, snapshot.rating)
        } else {
          const neural = getOrCreateNeural()
          const fenHistory = buildFenHistory(chessRef.current.history())
          const legalMoves = getUciLegalMoves(chessRef.current)
          const isBlack = chessRef.current.turn() === 'b'
          uci = await neural.getBestMove(
            snapshot.activeNeuralModel,
            fenHistory,
            legalMoves,
            isBlack,
          )
        }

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
          err instanceof Error ? err.message : 'Erro ao executar a engine no navegador.',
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

    stockfishRef.current?.stopSearch()
    neuralRef.current?.stopSearch()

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

    const snapshot = engineConfigRef.current
    if (snapshot.engineId === 'stockfish') {
      await getOrCreateStockfish().newGame().catch(() => undefined)
    } else {
      await getOrCreateNeural()
        .ensureModel(snapshot.activeNeuralModel)
        .catch(() => undefined)
    }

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
    setCachedStatus({ key: activeCacheKey, cached: true })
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
      if (chess.isCheckmate()) {
        playChessSound('victory')
      } else {
        playChessSound(
          classifyMoveSound(move, false, chess.inCheck()),
          { isCapture: Boolean(move.captured) },
        )
      }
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
    neuralRef.current?.stopSearch()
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
    neuralRef.current?.stopSearch()
    setEngineThinking(false)
    setResignedBy(playerColor)
  }

  const liveChess = useMemo(() => {
    const c = new Chess()
    for (const san of history) {
      c.move(san)
    }
    return c
  }, [history])

  const displayedPly =
    viewPly === null ? history.length : Math.max(0, Math.min(viewPly, history.length))
  const isViewingHistory = displayedPly < history.length

  const displayedPosition = useMemo(
    () => buildPositionAtPly(history, displayedPly),
    [history, displayedPly],
  )

  const capturedMaterial = useMemo(
    () => getCapturedMaterial(history.slice(0, displayedPly)),
    [history, displayedPly],
  )

  const fen = displayedPosition.chess.fen()
  const displayedLastMove = isViewingHistory ? displayedPosition.lastMove : lastMove
  const isCheck = displayedPosition.chess.inCheck()
  const gameStatus = getGameStatus(liveChess, resignedBy)

  const currentTurn: PlayerColor = displayedPosition.chess.turn() === 'w' ? 'white' : 'black'
  const legalDests = useMemo(
    () =>
      gameStarted && !gameStatus.isOver && !engineThinking && !isViewingHistory
        ? getLegalDests(liveChess)
        : new Map(),
    [liveChess, gameStarted, gameStatus.isOver, engineThinking, isViewingHistory],
  )

  const movePairs = useMemo(() => formatMovePairs(history), [history])
  const movesBoxRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (movesBoxRef.current && !isViewingHistory) {
      movesBoxRef.current.scrollTop = movesBoxRef.current.scrollHeight
    }
  }, [history.length, isViewingHistory])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (history.length === 0 || downloadDialogOpen) {
        return
      }
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setViewPly((prev) => {
          const cur = prev === null ? history.length : prev
          return Math.max(0, cur - 1)
        })
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        setViewPly((prev) => {
          if (prev === null) {
            return null
          }
          const next = prev + 1
          return next >= history.length ? null : next
        })
      } else if (event.key === 'Home') {
        event.preventDefault()
        setViewPly(0)
      } else if (event.key === 'End') {
        event.preventDefault()
        setViewPly(null)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [history.length, downloadDialogOpen])

  const opponentLabel =
    engineId === 'stockfish'
      ? `Stockfish 19 (${rating})`
      : activeNeuralModel.name

  function getCurrentPgn(): string {
    const whiteName = playerColor === 'white' ? 'Você' : opponentLabel
    const blackName = playerColor === 'black' ? 'Você' : opponentLabel
    return exportCleanPgn(liveChess, {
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
  const canMoveNow =
    gameStarted &&
    !gameStatus.isOver &&
    !engineThinking &&
    !isViewingHistory &&
    currentTurn === playerColor

  const opponentCapturedPieces =
    opponentColor === 'white'
      ? capturedMaterial.capturedByWhite
      : capturedMaterial.capturedByBlack
  const opponentAdvantage =
    opponentColor === 'white'
      ? capturedMaterial.whiteAdvantage
      : capturedMaterial.blackAdvantage
  const playerCapturedPieces =
    playerColor === 'white'
      ? capturedMaterial.capturedByWhite
      : capturedMaterial.capturedByBlack
  const playerAdvantage =
    playerColor === 'white'
      ? capturedMaterial.whiteAdvantage
      : capturedMaterial.blackAdvantage

  const activeDownloadBytes =
    engineId === 'stockfish' ? STOCKFISH_TOTAL_BYTES : activeNeuralModel.sizeBytes
  const activeSizeMb = (activeDownloadBytes / 1_000_000).toFixed(2).replace('.', ',')

  const downloadTitle =
    engineId === 'stockfish'
      ? 'Baixar engine Stockfish 19'
      : `Baixar modelo ${activeNeuralModel.name}`

  const downloadDescription =
    engineId === 'stockfish'
      ? `O Stockfish 19 (~${activeSizeMb} MB) será baixado e guardado no cache do navegador para rodar localmente sem depender do servidor.`
      : `O modelo ${activeNeuralModel.name} (~${activeSizeMb} MB) será baixado e guardado no cache do navegador para rodar localmente via WebGPU/WASM.`

  const handleDownloadModel = useCallback(
    (onProgress: (p: { loaded: number; total: number; percent: number }) => void, signal: AbortSignal) => {
      if (engineId === 'stockfish') {
        return downloadAndCacheStockfish(onProgress, signal)
      }
      return downloadAndCacheNeuralModel(activeNeuralModel, onProgress, signal)
    },
    [engineId, activeNeuralModel],
  )

  return (
    <section className="workspace-grid" aria-label="Jogar contra engine">
      <div className="board-column">
        <div className="player-bar">
          <div className="player-meta">
            <span className="player-name">
              <span className={`color-swatch ${opponentColor}`} aria-hidden="true" />
              {opponentLabel}
            </span>
            <CapturedPiecesStrip
              pieces={opponentCapturedPieces}
              pieceColor={playerColor}
              advantage={opponentAdvantage}
            />
          </div>
          <span className="player-status">
            {engineThinking
              ? 'Pensando…'
              : isViewingHistory
                ? `Lance ${displayedPly}/${history.length}`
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
          lastMove={displayedLastMove}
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
          <div className="player-meta">
            <span className="player-name">
              <span className={`color-swatch ${playerColor}`} aria-hidden="true" />
              Você
            </span>
            <CapturedPiecesStrip
              pieces={playerCapturedPieces}
              pieceColor={opponentColor}
              advantage={playerAdvantage}
            />
          </div>
          <span className="player-status">
            {!gameStarted
              ? 'Configure e inicie a partida'
              : isViewingHistory
                ? 'Visualizando histórico'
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
                {engineId === 'stockfish' ? 'Stockfish 19' : activeNeuralModel.name} (~
                {activeSizeMb} MB) ainda não está no cache do navegador. Baixe uma vez para jogar
                localmente.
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
                  Baixar modelo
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
            Jogar contra engine
          </h1>

          <div className="field-group">
            <span className="field-label">Engine</span>
            <div className="segmented" role="group" aria-label="Escolher engine">
              {(
                [
                  { id: 'stockfish', label: 'Stockfish' },
                  { id: 'maia', label: 'Maia Chess' },
                  { id: 'lc0', label: 'Lc0' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="segmented-btn"
                  aria-pressed={engineId === opt.id}
                  onClick={() => {
                    setEngineId(opt.id)
                    persistPrefs({ engineId: opt.id })
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {engineId === 'stockfish' && (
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
                  persistPrefs({ rating: next })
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
                      persistPrefs({ rating: preset.rating })
                    }}
                  >
                    {preset.rating}
                  </button>
                ))}
              </div>
            </div>
          )}

          {engineId === 'maia' && (
            <div className="field-group">
              <label className="field-label" htmlFor="maia-slider">
                <span>Rating humano (Maia)</span>
                <span className="mono">{maiaRating}</span>
              </label>
              <input
                id="maia-slider"
                className="range-input"
                type="range"
                min={1100}
                max={1900}
                step={100}
                value={maiaRating}
                onChange={(e) => {
                  const next = Number(e.target.value)
                  setMaiaRating(next)
                  persistPrefs({ maiaRating: next })
                }}
              />
              <span className="muted-text">{activeNeuralModel.description}</span>
              <div className="btn-row">
                {MAIA_RATINGS.filter((_, idx) => idx % 2 === 0).map((r) => (
                  <button
                    key={r}
                    type="button"
                    className="btn btn-sm"
                    aria-pressed={maiaRating === r}
                    onClick={() => {
                      setMaiaRating(r)
                      persistPrefs({ maiaRating: r })
                    }}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          )}

          {engineId === 'lc0' && (
            <div className="field-group">
              <span className="field-label">Rede neural Leela Chess Zero</span>
              <div className="segmented" role="group" aria-label="Escolher rede Lc0">
                {LC0_MODELS.map((model) => (
                  <button
                    key={model.id}
                    type="button"
                    className="segmented-btn"
                    aria-pressed={lc0ModelId === model.id}
                    onClick={() => {
                      setLc0ModelId(model.id as Lc0ModelId)
                      persistPrefs({ lc0ModelId: model.id as Lc0ModelId })
                    }}
                  >
                    {model.shortLabel}
                  </button>
                ))}
              </div>
              <span className="muted-text">
                {activeNeuralModel.eloLabel} — {activeNeuralModel.description}
              </span>
            </div>
          )}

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
                    persistPrefs({ color: opt.id })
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
                persistPrefs({ openingId: e.target.value })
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
          <div className="moves-header">
            <h2 className="panel-heading">Lances</h2>
            <div className="move-nav" role="group" aria-label="Navegar pelos lances">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Lance anterior"
                title="Lance anterior (←)"
                disabled={history.length === 0 || displayedPly <= 0}
                onClick={() => setViewPly(Math.max(0, displayedPly - 1))}
              >
                <ChevronLeftIcon size={16} />
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Próximo lance"
                title="Próximo lance (→)"
                disabled={!isViewingHistory}
                onClick={() => {
                  const next = displayedPly + 1
                  setViewPly(next >= history.length ? null : next)
                }}
              >
                <ChevronRightIcon size={16} />
              </button>
              {isViewingHistory && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setViewPly(null)}
                >
                  Atual
                </button>
              )}
            </div>
          </div>

          <div ref={movesBoxRef} className="moves-box" aria-label="Lista de lances">
            {movePairs.length === 0 ? (
              <p className="muted-text">Nenhum lance jogado ainda.</p>
            ) : (
              <div className="moves-grid mono">
                {movePairs.map((pair) => {
                  const whitePly = pair.moveNumber * 2 - 1
                  const blackPly = pair.moveNumber * 2
                  return (
                    <div key={pair.moveNumber} style={{ display: 'contents' }}>
                      <span className="move-num">{pair.moveNumber}.</span>
                      <button
                        type="button"
                        className={`move-cell${displayedPly === whitePly ? ' move-cell--active' : ''}`}
                        onClick={() =>
                          setViewPly(whitePly >= history.length ? null : whitePly)
                        }
                      >
                        {pair.white}
                      </button>
                      {pair.black ? (
                        <button
                          type="button"
                          className={`move-cell${displayedPly === blackPly ? ' move-cell--active' : ''}`}
                          onClick={() =>
                            setViewPly(blackPly >= history.length ? null : blackPly)
                          }
                        >
                          {pair.black}
                        </button>
                      ) : (
                        <span />
                      )}
                    </div>
                  )
                })}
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

      <EngineDownloadDialog
        open={downloadDialogOpen}
        title={downloadTitle}
        description={downloadDescription}
        sizeBytes={activeDownloadBytes}
        onDownload={handleDownloadModel}
        onClose={() => {
          setDownloadDialogOpen(false)
          setPendingStartAfterDownload(false)
        }}
        onDownloaded={handleDownloaded}
      />
    </section>
  )
}
