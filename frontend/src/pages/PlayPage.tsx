import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import type { DrawShape } from 'chessground/draw'
import type { Key } from 'chessground/types'
import { ChessBoard, type MoveBadge, type PendingPromotion } from '../components/ChessBoard'
import { EngineDownloadDialog } from '../components/EngineDownloadDialog'
import { EvalBar } from '../components/EvalBar'
import {
  AlertCircleIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  FlagIcon,
  LightbulbIcon,
  PlayIcon,
  RefreshCwIcon,
  RotateCcwIcon,
} from '../components/Icons'
import { OPENINGS } from '../data/openings'
import type { PlayerColor } from '../data/openings/types'
import type { EngineEval } from '../engine/evalTypes'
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
import {
  classifyReviewedMove,
  evaluateTerminalPosition,
  MOVE_CLASSIFICATION_META,
  MOVE_CLASSIFICATION_ORDER,
  summarizePlayerReview,
  uciToSan,
  type ReviewedPly,
} from '../services/gameReview'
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

function uciToBoardShapes(uci: string | null | undefined, brush: string): DrawShape[] {
  if (!uci || uci.length < 4) {
    return []
  }
  return [{ orig: uci.slice(0, 2) as Key, dest: uci.slice(2, 4) as Key, brush }]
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

  const [liveEval, setLiveEval] = useState<EngineEval | null>(null)
  const [evalLoading, setEvalLoading] = useState<boolean>(false)
  const [hintState, setHintState] = useState<{
    fen: string
    uci: string
    san: string | null
  } | null>(null)
  const [hintLoading, setHintLoading] = useState<boolean>(false)

  const [reviewStatus, setReviewStatus] = useState<'idle' | 'running' | 'done' | 'error'>('idle')
  const [reviewProgress, setReviewProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  })
  const [reviewPlies, setReviewPlies] = useState<ReviewedPly[]>([])
  const [reviewInitialEval, setReviewInitialEval] = useState<EngineEval | null>(null)
  const [reviewError, setReviewError] = useState<string | null>(null)

  const chessRef = useRef<Chess>(new Chess())
  const gameIdRef = useRef<number>(0)
  const evalTokenRef = useRef<number>(0)
  const reviewRunIdRef = useRef<number>(0)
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
      evalTokenRef.current += 1
      reviewRunIdRef.current += 1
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

  const evaluateCurrentPosition = useCallback(
    async (expectedGameId: number, expectedPly: number) => {
      const token = ++evalTokenRef.current
      const snapshot = engineConfigRef.current
      const targetChess = chessRef.current
      const terminal = evaluateTerminalPosition(targetChess)
      if (terminal) {
        setLiveEval(terminal)
        setEvalLoading(false)
        return
      }

      const targetFen = targetChess.fen()
      const fenHistory = buildFenHistory(targetChess.history())
      const legalMoves = getUciLegalMoves(targetChess)
      const isBlack = targetChess.turn() === 'b'
      setEvalLoading(true)

      try {
        const evaluated =
          snapshot.engineId === 'stockfish'
            ? await getOrCreateStockfish().evaluatePosition(targetFen, {
                depth: 10,
                movetime: 140,
              })
            : await getOrCreateNeural().evaluatePosition(
                snapshot.activeNeuralModel,
                fenHistory,
                legalMoves,
                isBlack,
                0,
              )

        if (
          evalTokenRef.current !== token ||
          gameIdRef.current !== expectedGameId ||
          chessRef.current.history().length !== expectedPly
        ) {
          return
        }
        if (evaluated) {
          setLiveEval(evaluated)
        }
      } catch {
        // Ignore silent background evaluation cancellation errors
      } finally {
        if (evalTokenRef.current === token) {
          setEvalLoading(false)
        }
      }
    },
    [],
  )

  const requestEngineMove = useCallback(
    async (expectedGameId: number, expectedPly: number, currentFen: string) => {
      clearEngineDelay()
      evalTokenRef.current += 1
      setEvalLoading(false)
      setEngineError(null)
      setEngineThinking(true)
      const startedAt = performance.now()
      const snapshot = engineConfigRef.current

      try {
        let uci: string | null = null
        let preMoveEval: EngineEval | null = null

        if (snapshot.engineId === 'stockfish') {
          const client = getOrCreateStockfish()
          const res = await client.getBestMoveWithEval(currentFen, snapshot.rating)
          uci = res.move
          preMoveEval = res.eval
        } else {
          const neural = getOrCreateNeural()
          const fenHistory = buildFenHistory(chessRef.current.history())
          const legalMoves = getUciLegalMoves(chessRef.current)
          const isBlack = chessRef.current.turn() === 'b'
          const res = await neural.getBestMoveWithEval(
            snapshot.activeNeuralModel,
            fenHistory,
            legalMoves,
            isBlack,
          )
          uci = res.move
          preMoveEval = res.eval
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
        if (chessRef.current.isCheckmate()) {
          playChessSound('defeat')
        } else {
          playChessSound(
            classifyMoveSound(
              applied,
              false,
              chessRef.current.inCheck(),
            ),
            { isCapture: Boolean(applied.captured) },
          )
        }
        syncFromChess([applied.from, applied.to])
        setEngineThinking(false)

        const terminal = evaluateTerminalPosition(chessRef.current)
        if (terminal) {
          setLiveEval(terminal)
        } else {
          if (preMoveEval) {
            setLiveEval({ ...preMoveEval, bestMove: null })
          }
          void evaluateCurrentPosition(expectedGameId, chessRef.current.history().length)
        }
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
    [clearEngineDelay, evaluateCurrentPosition, syncFromChess],
  )

  const startNewGame = useCallback(async () => {
    preloadSounds()
    clearEngineDelay()
    evalTokenRef.current += 1
    reviewRunIdRef.current += 1
    setEngineError(null)
    setEngineThinking(false)
    setEvalLoading(false)
    setHintState(null)
    setHintLoading(false)
    setReviewStatus('idle')
    setReviewProgress({ done: 0, total: 0 })
    setReviewPlies([])
    setReviewInitialEval(null)
    setReviewError(null)
    setLiveEval({ scoreCp: 0, mateIn: null, whiteWinProb: 0.5, bestMove: null })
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
    if (!status.isOver) {
      if (initialTurn !== resolvedColor) {
        void requestEngineMove(nextId, chess.history().length, chess.fen())
      } else if (basePly > 0) {
        void evaluateCurrentPosition(nextId, basePly)
      }
    }
  }, [clearEngineDelay, colorChoice, evaluateCurrentPosition, openingChoice, requestEngineMove, syncFromChess])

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
      evalTokenRef.current += 1
      setEvalLoading(false)
      setHintState(null)
      setHintLoading(false)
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
      } else {
        const terminal = evaluateTerminalPosition(chess)
        if (terminal) {
          setLiveEval(terminal)
        }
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
    evalTokenRef.current += 1
    reviewRunIdRef.current += 1
    clearEngineDelay()
    stockfishRef.current?.stopSearch()
    neuralRef.current?.stopSearch()
    setPendingPromotion(null)
    setEngineError(null)
    setHintState(null)
    setHintLoading(false)
    setEvalLoading(false)
    setReviewStatus('idle')
    setReviewPlies([])
    setReviewInitialEval(null)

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
    if (chess.history().length === 0) {
      setLiveEval({ scoreCp: 0, mateIn: null, whiteWinProb: 0.5, bestMove: null })
    } else {
      void evaluateCurrentPosition(gameIdRef.current, chess.history().length)
    }
  }

  function handleResign() {
    if (!gameStarted || gameStatus.isOver) {
      return
    }
    gameIdRef.current += 1
    evalTokenRef.current += 1
    clearEngineDelay()
    stockfishRef.current?.stopSearch()
    neuralRef.current?.stopSearch()
    setEngineThinking(false)
    setEvalLoading(false)
    setHintState(null)
    setHintLoading(false)
    setResignedBy(playerColor)
  }

  async function handleHintClick() {
    if (!canMoveNow || hintLoading) {
      return
    }
    const targetChess = chessRef.current
    const targetFen = targetChess.fen()

    if (hintState && hintState.fen === targetFen) {
      setHintState(null)
      return
    }

    const existingBest = liveEval?.bestMove
    const existingSan = existingBest ? uciToSan(targetFen, existingBest) : null
    if (existingBest && existingSan) {
      setHintState({ fen: targetFen, uci: existingBest, san: existingSan })
      return
    }

    const currentGameId = gameIdRef.current
    const currentPly = targetChess.history().length
    const snapshot = engineConfigRef.current
    const fenHistory = buildFenHistory(targetChess.history())
    const legalMoves = getUciLegalMoves(targetChess)
    const isBlack = targetChess.turn() === 'b'

    setHintLoading(true)
    setEvalLoading(true)
    try {
      const evaluated =
        snapshot.engineId === 'stockfish'
          ? await getOrCreateStockfish().evaluatePosition(targetFen, {
              depth: 10,
              movetime: 180,
            })
          : await getOrCreateNeural().evaluatePosition(
              snapshot.activeNeuralModel,
              fenHistory,
              legalMoves,
              isBlack,
              0,
            )

      if (
        gameIdRef.current !== currentGameId ||
        chessRef.current.history().length !== currentPly
      ) {
        return
      }
      if (evaluated) {
        setLiveEval(evaluated)
        if (evaluated.bestMove) {
          setHintState({
            fen: targetFen,
            uci: evaluated.bestMove,
            san: uciToSan(targetFen, evaluated.bestMove),
          })
        }
      }
    } catch (err) {
      setEngineError(err instanceof Error ? err.message : 'Erro ao calcular dica.')
    } finally {
      setHintLoading(false)
      setEvalLoading(false)
    }
  }

  async function handleStartReview() {
    if (!gameStarted || !gameStatus.isOver || history.length === 0 || reviewStatus === 'running') {
      return
    }

    const runId = ++reviewRunIdRef.current
    evalTokenRef.current += 1
    setEvalLoading(false)
    setHintState(null)
    setReviewStatus('running')
    setReviewError(null)
    setReviewPlies([])
    setReviewInitialEval(null)

    stockfishRef.current?.stopSearch()
    neuralRef.current?.stopSearch()

    const replay = new Chess()
    const fens: string[] = [replay.fen()]
    const fenHistories: string[][] = [[replay.fen()]]
    const legalMovesList: string[][] = [getUciLegalMoves(replay)]
    const isBlacks: boolean[] = [replay.turn() === 'b']
    const terminalEvals: (EngineEval | null)[] = [evaluateTerminalPosition(replay)]

    const ucis: string[] = []
    const sans: string[] = []
    const movers: PlayerColor[] = []
    const isCheckmates: boolean[] = []

    for (const san of history) {
      const mover: PlayerColor = replay.turn() === 'w' ? 'white' : 'black'
      const move = replay.move(san)
      ucis.push(`${move.from}${move.to}${move.promotion ?? ''}`)
      sans.push(move.san)
      movers.push(mover)
      isCheckmates.push(replay.isCheckmate())
      const nextFen = replay.fen()
      fens.push(nextFen)
      fenHistories.push([...fenHistories[fenHistories.length - 1], nextFen])
      legalMovesList.push(getUciLegalMoves(replay))
      isBlacks.push(replay.turn() === 'b')
      terminalEvals.push(evaluateTerminalPosition(replay))
    }

    const totalPositions = fens.length
    setReviewProgress({ done: 0, total: totalPositions })

    const snapshot = engineConfigRef.current
    const useStockfishForReview =
      snapshot.engineId === 'stockfish' || (await isStockfishCached())
    const evals: EngineEval[] = []

    try {
      for (let i = 0; i < totalPositions; i += 1) {
        if (reviewRunIdRef.current !== runId) {
          return
        }
        const term = terminalEvals[i]
        let posEval: EngineEval | null = term
        if (!posEval) {
          posEval = useStockfishForReview
            ? await getOrCreateStockfish().evaluatePosition(fens[i], {
                depth: 12,
                movetime: 200,
              })
            : await getOrCreateNeural().evaluatePosition(
                snapshot.activeNeuralModel,
                fenHistories[i],
                legalMovesList[i],
                isBlacks[i],
                0,
              )
        }
        if (reviewRunIdRef.current !== runId) {
          return
        }
        evals.push(
          posEval ?? {
            scoreCp: 0,
            mateIn: null,
            whiteWinProb: 0.5,
            bestMove: null,
          },
        )
        setReviewProgress({ done: i + 1, total: totalPositions })
      }

      const reviewed: ReviewedPly[] = []
      for (let i = 0; i < ucis.length; i += 1) {
        const evalBefore = evals[i]
        const evalAfter = evals[i + 1]
        const bestMoveUci = evalBefore.bestMove
        const bestMoveSan = uciToSan(fens[i], bestMoveUci)
        const result = classifyReviewedMove({
          playedUci: ucis[i],
          bestMoveUci,
          evalBefore,
          evalAfter,
          mover: movers[i],
          isCheckmate: isCheckmates[i],
        })
        reviewed.push({
          ply: i + 1,
          san: sans[i],
          uci: ucis[i],
          mover: movers[i],
          classification: result.classification,
          label: result.label,
          cpLoss: result.cpLoss,
          evalBefore,
          evalAfter,
          bestMoveUci,
          bestMoveSan,
        })
      }

      if (reviewRunIdRef.current !== runId) {
        return
      }
      setReviewInitialEval(evals[0] ?? null)
      setReviewPlies(reviewed)
      setReviewStatus('done')
      if (reviewed.length > 0) {
        setViewPly(1 >= history.length ? null : 1)
      }
    } catch (err) {
      if (reviewRunIdRef.current !== runId) {
        return
      }
      setReviewStatus('error')
      setReviewError(err instanceof Error ? err.message : 'Não foi possível avaliar a partida.')
    }
  }

  function handleReturnToSetup() {
    playChessSound('restart')
    gameIdRef.current += 1
    evalTokenRef.current += 1
    reviewRunIdRef.current += 1
    clearEngineDelay()
    stockfishRef.current?.stopSearch()
    neuralRef.current?.stopSearch()
    chessRef.current = new Chess()
    setGameStarted(false)
    setEngineThinking(false)
    setEvalLoading(false)
    setEngineError(null)
    setPendingPromotion(null)
    setHintState(null)
    setHintLoading(false)
    setResignedBy(null)
    setHistory([])
    setLastMove(undefined)
    setViewPly(null)
    setLiveEval(null)
    setReviewStatus('idle')
    setReviewProgress({ done: 0, total: 0 })
    setReviewPlies([])
    setReviewInitialEval(null)
    setReviewError(null)
    setCopiedPgn(false)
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
  const isGameOver = gameStatus.isOver

  const currentTurn: PlayerColor = displayedPosition.chess.turn() === 'w' ? 'white' : 'black'
  const legalDests = useMemo(
    () =>
      gameStarted && !isGameOver && !engineThinking && !isViewingHistory
        ? getLegalDests(liveChess)
        : new Map(),
    [liveChess, gameStarted, isGameOver, engineThinking, isViewingHistory],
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

  const reviewByPly = useMemo(() => {
    const map = new Map<number, ReviewedPly>()
    for (const item of reviewPlies) {
      map.set(item.ply, item)
    }
    return map
  }, [reviewPlies])

  const reviewSummary = useMemo(
    () => (reviewStatus === 'done' ? summarizePlayerReview(reviewPlies, playerColor) : null),
    [reviewStatus, reviewPlies, playerColor],
  )

  const selectedReviewedPly =
    reviewStatus === 'done' && displayedPly > 0 ? reviewByPly.get(displayedPly) ?? null : null

  const selectedMoveBadge: MoveBadge | null = useMemo(() => {
    if (!selectedReviewedPly || selectedReviewedPly.uci.length < 4) {
      return null
    }
    return {
      square: selectedReviewedPly.uci.slice(2, 4) as Key,
      classification: selectedReviewedPly.classification,
      shortTag: MOVE_CLASSIFICATION_META[selectedReviewedPly.classification].shortTag,
      label: selectedReviewedPly.label,
    }
  }, [selectedReviewedPly])

  const displayedEval: EngineEval | null = useMemo(() => {
    if (reviewStatus === 'done') {
      if (displayedPly === 0) {
        return reviewInitialEval
      }
      return reviewByPly.get(displayedPly)?.evalAfter ?? liveEval
    }
    return liveEval
  }, [reviewStatus, displayedPly, reviewInitialEval, reviewByPly, liveEval])

  const boardShapes = useMemo<DrawShape[]>(() => {
    if (reviewStatus === 'done') {
      if (!displayedPosition.chess.isGameOver() && displayedEval?.bestMove) {
        return uciToBoardShapes(displayedEval.bestMove, 'demo')
      }
      return []
    }
    if (hintState && hintState.fen === fen && !isViewingHistory && !isGameOver) {
      return uciToBoardShapes(hintState.uci, 'hint')
    }
    return []
  }, [reviewStatus, displayedPosition.chess, displayedEval, hintState, fen, isViewingHistory, isGameOver])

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

        <div className="board-with-eval">
          <EvalBar
            evalData={gameStarted ? displayedEval : null}
            orientation={playerColor}
            loading={evalLoading && !isViewingHistory && reviewStatus !== 'done'}
          />
          <ChessBoard
            fen={fen}
            orientation={playerColor}
            turnColor={currentTurn}
            dests={legalDests}
            movableColor={canMoveNow ? playerColor : undefined}
            lastMove={displayedLastMove}
            check={isCheck ? currentTurn : false}
            drawableShapes={boardShapes}
            moveBadge={selectedMoveBadge}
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
        </div>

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
          <div className="notice notice-success notice-review" role="status">
            <CheckIcon className="notice-icon" />
            <div className="notice-body">
              <div>
                <strong>Fim de partida ({gameStatus.resultTag})</strong>
                <div>{gameStatus.reasonLabel}</div>
              </div>
              {history.length > 0 && reviewStatus !== 'done' && (
                <div className="review-cta">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={reviewStatus === 'running'}
                    onClick={() => void handleStartReview()}
                  >
                    {reviewStatus === 'running'
                      ? `Avaliando lance ${reviewProgress.done}/${reviewProgress.total}…`
                      : 'Avaliar partida'}
                  </button>
                  {reviewStatus === 'running' && reviewProgress.total > 0 && (
                    <div className="progress-track" aria-hidden="true">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.round((reviewProgress.done / reviewProgress.total) * 100)}%`,
                        }}
                      />
                    </div>
                  )}
                  {reviewStatus === 'error' && reviewError && (
                    <span className="muted-text">{reviewError}</span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {reviewSummary && (
          <div className="panel review-panel" aria-label="Resumo da avaliação da partida">
            <h2 className="panel-heading">Avaliação da partida</h2>
            <div className="review-summary-grid">
              {MOVE_CLASSIFICATION_ORDER.map((cls) => (
                <div key={cls} className={`review-pill review-pill--${cls}`}>
                  <span className="review-pill-label">{MOVE_CLASSIFICATION_META[cls].label}</span>
                  <span className="review-pill-count mono">{reviewSummary.counts[cls]}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {!gameStarted ? (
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
              <PlayIcon size={16} />
              Iniciar partida
            </button>
          </div>
        ) : (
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

          {hintState && hintState.fen === fen && !isViewingHistory && !gameStatus.isOver && (
            <div className="notice notice-hint" role="status">
              <LightbulbIcon className="notice-icon" />
              <span>
                Melhor lance sugerido:{' '}
                <strong className="mono">{hintState.san ?? hintState.uci}</strong>
              </span>
            </div>
          )}

          {selectedReviewedPly && (
            <div
              className={`review-move-banner review-move-banner--${selectedReviewedPly.classification}`}
              role="status"
            >
              <div className="review-move-top">
                <div className="review-move-main">
                  <strong className="mono">
                    {Math.ceil(selectedReviewedPly.ply / 2)}
                    {selectedReviewedPly.mover === 'white' ? '.' : '...'} {selectedReviewedPly.san}
                  </strong>
                  <span>— {selectedReviewedPly.label}</span>
                </div>
                <div className="move-nav" role="group" aria-label="Navegar revisão">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={displayedPly <= 1}
                    onClick={() => setViewPly(Math.max(1, displayedPly - 1))}
                  >
                    <ChevronLeftIcon size={15} />
                    Anterior
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={!isViewingHistory}
                    onClick={() => {
                      const next = displayedPly + 1
                      setViewPly(next >= history.length ? null : next)
                    }}
                  >
                    Próximo
                    <ChevronRightIcon size={15} />
                  </button>
                </div>
              </div>
              {selectedReviewedPly.classification !== 'best' &&
                selectedReviewedPly.bestMoveSan && (
                  <span className="review-best-hint">
                    Melhor lance: <strong className="mono">{selectedReviewedPly.bestMoveSan}</strong>
                  </span>
                )}
            </div>
          )}

          <div ref={movesBoxRef} className="moves-box" aria-label="Lista de lances">
            {movePairs.length === 0 ? (
              <p className="muted-text">Nenhum lance jogado ainda.</p>
            ) : (
              <div className="moves-grid mono">
                {movePairs.map((pair) => {
                  const whitePly = pair.moveNumber * 2 - 1
                  const blackPly = pair.moveNumber * 2
                  const whiteReview = reviewByPly.get(whitePly)
                  const blackReview = reviewByPly.get(blackPly)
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
                        <span>{pair.white}</span>
                        {whiteReview && (
                          <span
                            className={`review-tag review-tag--${whiteReview.classification}`}
                            title={whiteReview.label}
                          >
                            {MOVE_CLASSIFICATION_META[whiteReview.classification].shortTag}
                          </span>
                        )}
                      </button>
                      {pair.black ? (
                        <button
                          type="button"
                          className={`move-cell${displayedPly === blackPly ? ' move-cell--active' : ''}`}
                          onClick={() =>
                            setViewPly(blackPly >= history.length ? null : blackPly)
                          }
                        >
                          <span>{pair.black}</span>
                          {blackReview && (
                            <span
                              className={`review-tag review-tag--${blackReview.classification}`}
                              title={blackReview.label}
                            >
                              {MOVE_CLASSIFICATION_META[blackReview.classification].shortTag}
                            </span>
                          )}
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
              aria-pressed={Boolean(hintState && hintState.fen === fen)}
              disabled={!canMoveNow || hintLoading}
              onClick={() => void handleHintClick()}
              title="Mostrar melhor lance da engine"
            >
              <LightbulbIcon size={15} />
              {hintLoading ? 'Calculando…' : 'Dica'}
            </button>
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
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleReturnToSetup}
            >
              <RefreshCwIcon size={15} />
              Nova partida
            </button>
          </div>
        </div>
        )}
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
