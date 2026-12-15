import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import type { DrawShape } from 'chessground/draw'
import type { Key } from 'chessground/types'
import { ChessBoard, type MoveBadge, type PendingPromotion } from '../components/ChessBoard'
import { EngineDownloadDialog } from '../components/EngineDownloadDialog'
import { EvalBar } from '../components/EvalBar'
import {
  ActivityIcon,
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
import { findBookMove, normalizeBookFen } from '../data/openingBook'
import type { PlayerColor } from '../data/openings/types'
import type { EngineEval } from '../engine/evalTypes'
import {
  countCachedModels,
  downloadAndCacheAllModels,
  downloadAndCacheNeuralModel,
  isNeuralModelCached,
} from '../engine/neural/modelCache'
import {
  ALL_NEURAL_MODELS,
  ALL_NEURAL_TOTAL_BYTES,
  getLc0Model,
  getMaiaModel,
  LC0_MODELS,
  MAIA_MODELS,
  MAIA_RATINGS,
  MAIA_TOTAL_BYTES,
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
  onOpenInAnalysis?: (pgn: string) => void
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

function createReviewedPly(input: {
  ply: number
  san: string
  uci: string
  mover: PlayerColor
  fenBefore: string
  evalBefore: EngineEval
  evalAfter: EngineEval
  isCheckmate?: boolean
}): ReviewedPly {
  const result = classifyReviewedMove({
    playedUci: input.uci,
    bestMoveUci: input.evalBefore.bestMove,
    evalBefore: input.evalBefore,
    evalAfter: input.evalAfter,
    mover: input.mover,
    isCheckmate: input.isCheckmate,
    fenBefore: input.fenBefore,
  })
  return {
    ply: input.ply,
    san: input.san,
    uci: input.uci,
    mover: input.mover,
    classification: result.classification,
    label: result.label,
    bookName: result.bookName,
    cpLoss: result.cpLoss,
    evalBefore: input.evalBefore,
    evalAfter: input.evalAfter,
    bestMoveUci: input.evalBefore.bestMove,
    bestMoveSan: uciToSan(input.fenBefore, input.evalBefore.bestMove),
  }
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

export function PlayPage({ progress, onUpdateProgress, onOpenInAnalysis }: PlayPageProps) {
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
  const [maiaCachedCount, setMaiaCachedCount] = useState<number>(0)
  const [allEnginesCached, setAllEnginesCached] = useState<boolean>(false)
  const [downloadMode, setDownloadMode] = useState<'single' | 'all-maia' | 'all-engines'>('single')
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

  const [liveAnalysisEnabled, setLiveAnalysisEnabled] = useState<boolean>(true)
  const [liveMoveAnalyses, setLiveMoveAnalyses] = useState<Record<number, ReviewedPly>>({})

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
  const evalCacheRef = useRef<Map<string, EngineEval>>(new Map())
  const liveAnalysisRef = useRef<boolean>(liveAnalysisEnabled)

  useEffect(() => {
    liveAnalysisRef.current = liveAnalysisEnabled
  }, [liveAnalysisEnabled])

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

  const fetchCacheSummary = useCallback(async () => {
    const [maiaCount, allNeuralCount, sfCached] = await Promise.all([
      countCachedModels(MAIA_MODELS),
      countCachedModels(ALL_NEURAL_MODELS),
      isStockfishCached(),
    ])
    return {
      maiaCount,
      allCached: sfCached && allNeuralCount === ALL_NEURAL_MODELS.length,
    }
  }, [])

  const refreshCacheSummary = useCallback(() => {
    void fetchCacheSummary().then((summary) => {
      setMaiaCachedCount(summary.maiaCount)
      setAllEnginesCached(summary.allCached)
    })
  }, [fetchCacheSummary])

  useEffect(() => {
    let active = true
    const key = activeCacheKey
    const check =
      engineId === 'stockfish'
        ? isStockfishCached()
        : isNeuralModelCached(activeNeuralModel)
    Promise.all([check, fetchCacheSummary()]).then(([cached, summary]) => {
      if (active) {
        setCachedStatus({ key, cached })
        setMaiaCachedCount(summary.maiaCount)
        setAllEnginesCached(summary.allCached)
      }
    })
    return () => {
      active = false
    }
  }, [engineId, activeNeuralModel, activeCacheKey, fetchCacheSummary])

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

  const evaluatePositionWithCache = useCallback(
    async (
      targetFen: string,
      fenHistory: string[],
      legalMoves: string[],
      isBlack: boolean,
      forceStockfishAnalysis = false,
    ): Promise<EngineEval | null> => {
      const snapshot = engineConfigRef.current
      const useStockfish = snapshot.engineId === 'stockfish' || forceStockfishAnalysis
      const cacheTag = useStockfish ? 'stockfish' : snapshot.activeNeuralModel.id
      const cacheKey = `${cacheTag}:${normalizeBookFen(targetFen)}`
      const cached = evalCacheRef.current.get(cacheKey)
      if (cached) {
        return cached
      }

      const evaluated = useStockfish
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

      if (evaluated) {
        evalCacheRef.current.set(cacheKey, evaluated)
      }
      return evaluated
    },
    [],
  )

  // StockfishClient cancels an earlier request when searchToken advances concurrently,
  // so before/after Stockfish evaluations must run sequentially rather than via Promise.all.
  const evaluatePairWithStockfish = useCallback(
    async (
      fenBefore: string,
      fenAfter: string,
      knownEvalBefore: EngineEval | null,
      knownEvalAfter: EngineEval | null,
    ): Promise<{ evalBefore: EngineEval | null; evalAfter: EngineEval | null }> => {
      const evalBefore = knownEvalBefore?.bestMove
        ? knownEvalBefore
        : await evaluatePositionWithCache(fenBefore, [], [], fenBefore.split(' ')[1] === 'b', true)

      if (!evalBefore) {
        return { evalBefore: null, evalAfter: null }
      }

      const evalAfter = knownEvalAfter
        ? knownEvalAfter
        : await evaluatePositionWithCache(fenAfter, [], [], fenAfter.split(' ')[1] === 'b', true)

      return { evalBefore, evalAfter }
    },
    [evaluatePositionWithCache],
  )

  const evaluateCurrentPosition = useCallback(
    async (
      expectedGameId: number,
      expectedPly: number,
      pendingEngineMove?: {
        ply: number
        fenBefore: string
        uci: string
        san: string
        mover: PlayerColor
      },
    ) => {
      const token = ++evalTokenRef.current
      const targetChess = chessRef.current
      const terminal = evaluateTerminalPosition(targetChess)
      if (terminal) {
        setLiveEval(terminal)
        setEvalLoading(false)
        if (pendingEngineMove && liveAnalysisRef.current) {
          const sfBefore = await evaluatePositionWithCache(
            pendingEngineMove.fenBefore,
            [],
            [],
            pendingEngineMove.mover === 'black',
            true,
          )
          if (
            gameIdRef.current !== expectedGameId ||
            chessRef.current.history().length !== expectedPly
          ) {
            return
          }
          if (sfBefore) {
            const reviewed = createReviewedPly({
              ply: pendingEngineMove.ply,
              san: pendingEngineMove.san,
              uci: pendingEngineMove.uci,
              mover: pendingEngineMove.mover,
              fenBefore: pendingEngineMove.fenBefore,
              evalBefore: sfBefore,
              evalAfter: terminal,
              isCheckmate: targetChess.isCheckmate(),
            })
            setLiveMoveAnalyses((prev) => ({ ...prev, [pendingEngineMove.ply]: reviewed }))
          }
        }
        return
      }

      const targetFen = targetChess.fen()
      const fenHistory = buildFenHistory(targetChess.history())
      const legalMoves = getUciLegalMoves(targetChess)
      const isBlack = targetChess.turn() === 'b'
      setEvalLoading(true)

      try {
        const snapshot = engineConfigRef.current
        const bookHit =
          pendingEngineMove && liveAnalysisRef.current
            ? findBookMove(pendingEngineMove.fenBefore, pendingEngineMove.uci)
            : null
        const needEngineAnalysis =
          Boolean(pendingEngineMove) && liveAnalysisRef.current && !bookHit

        let evaluated: EngineEval | null = null
        let sfBefore: EngineEval | null = null
        let sfAfter: EngineEval | null = null

        if (snapshot.engineId === 'stockfish') {
          evaluated = await evaluatePositionWithCache(
            targetFen,
            fenHistory,
            legalMoves,
            isBlack,
            false,
          )
          if (
            evalTokenRef.current !== token ||
            gameIdRef.current !== expectedGameId ||
            chessRef.current.history().length !== expectedPly
          ) {
            return
          }
          if (needEngineAnalysis && pendingEngineMove) {
            sfBefore = await evaluatePositionWithCache(
              pendingEngineMove.fenBefore,
              [],
              [],
              pendingEngineMove.mover === 'black',
              true,
            )
            sfAfter = evaluated
          }
        } else {
          const [neuralEval, sfPair] = await Promise.all([
            evaluatePositionWithCache(targetFen, fenHistory, legalMoves, isBlack, false),
            needEngineAnalysis && pendingEngineMove
              ? evaluatePairWithStockfish(pendingEngineMove.fenBefore, targetFen, null, null)
              : Promise.resolve({ evalBefore: null, evalAfter: null }),
          ])
          evaluated = neuralEval
          sfBefore = sfPair.evalBefore
          sfAfter = sfPair.evalAfter
        }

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
        if (pendingEngineMove && needEngineAnalysis && sfBefore && sfAfter) {
          const reviewed = createReviewedPly({
            ply: pendingEngineMove.ply,
            san: pendingEngineMove.san,
            uci: pendingEngineMove.uci,
            mover: pendingEngineMove.mover,
            fenBefore: pendingEngineMove.fenBefore,
            evalBefore: sfBefore,
            evalAfter: sfAfter,
          })
          setLiveMoveAnalyses((prev) => ({ ...prev, [pendingEngineMove.ply]: reviewed }))
        }
      } catch {
        // Ignore silent background evaluation cancellation errors
      } finally {
        if (evalTokenRef.current === token) {
          setEvalLoading(false)
        }
      }
    },
    [evaluatePairWithStockfish, evaluatePositionWithCache],
  )

  const requestEngineMove = useCallback(
    async (
      expectedGameId: number,
      expectedPly: number,
      currentFen: string,
      pendingPlayerMove?: {
        ply: number
        fenBefore: string
        fenHistoryBefore: string[]
        legalBefore: string[]
        isBlackBefore: boolean
        uci: string
        san: string
        mover: PlayerColor
        knownEvalBefore: EngineEval | null
        isBook: boolean
      },
    ) => {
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

        const fenHistory = buildFenHistory(chessRef.current.history())
        const legalMoves = getUciLegalMoves(chessRef.current)
        const isBlack = chessRef.current.turn() === 'b'

        if (snapshot.engineId === 'stockfish') {
          const client = getOrCreateStockfish()
          const res = await client.getBestMoveWithEval(currentFen, snapshot.rating)
          uci = res.move
          preMoveEval = res.eval
        } else {
          const neural = getOrCreateNeural()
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

        // Analyze player's move via Stockfish during the 1.3s engine wait window
        if (
          liveAnalysisRef.current &&
          pendingPlayerMove &&
          !pendingPlayerMove.isBook
        ) {
          const knownBefore =
            snapshot.engineId === 'stockfish' && pendingPlayerMove.knownEvalBefore?.bestMove
              ? pendingPlayerMove.knownEvalBefore
              : null
          const knownAfter =
            snapshot.engineId === 'stockfish' && snapshot.rating >= 2800
              ? preMoveEval
              : null

          const { evalBefore, evalAfter } = await evaluatePairWithStockfish(
            pendingPlayerMove.fenBefore,
            currentFen,
            knownBefore,
            knownAfter,
          )

          if (
            gameIdRef.current !== expectedGameId ||
            chessRef.current.history().length !== expectedPly
          ) {
            return
          }

          if (evalBefore && evalAfter) {
            if (snapshot.engineId === 'stockfish') {
              setLiveEval(evalAfter)
            }
            const reviewed = createReviewedPly({
              ply: pendingPlayerMove.ply,
              san: pendingPlayerMove.san,
              uci: pendingPlayerMove.uci,
              mover: pendingPlayerMove.mover,
              fenBefore: pendingPlayerMove.fenBefore,
              evalBefore,
              evalAfter,
            })
            setLiveMoveAnalyses((prev) => ({ ...prev, [pendingPlayerMove.ply]: reviewed }))
          }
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
        const appliedUci = uci.trim().toLowerCase()
        const enginePly = chessRef.current.history().length
        const engineMover: PlayerColor = isBlack ? 'black' : 'white'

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

        if (liveAnalysisRef.current) {
          const engineBook = findBookMove(currentFen, appliedUci)
          if (engineBook) {
            const neutral: EngineEval = preMoveEval ?? {
              scoreCp: 0,
              mateIn: null,
              whiteWinProb: 0.5,
              bestMove: appliedUci,
            }
            setLiveMoveAnalyses((prev) => ({
              ...prev,
              [enginePly]: {
                ply: enginePly,
                san: applied.san,
                uci: appliedUci,
                mover: engineMover,
                classification: 'book',
                label: MOVE_CLASSIFICATION_META.book.label,
                bookName: engineBook.openingName,
                cpLoss: 0,
                evalBefore: neutral,
                evalAfter: { ...neutral, bestMove: null },
                bestMoveUci: appliedUci,
                bestMoveSan: applied.san,
              },
            }))
          }
        }

        const terminal = evaluateTerminalPosition(chessRef.current)
        if (terminal) {
          setLiveEval(terminal)
        } else {
          if (preMoveEval) {
            setLiveEval({ ...preMoveEval, bestMove: null })
          }
          void evaluateCurrentPosition(expectedGameId, enginePly, {
            ply: enginePly,
            fenBefore: currentFen,
            uci: appliedUci,
            san: applied.san,
            mover: engineMover,
          })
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
    [clearEngineDelay, evaluateCurrentPosition, evaluatePairWithStockfish, syncFromChess],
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
    setLiveMoveAnalyses({})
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

    if (basePly > 0) {
      const bookEntries: Record<number, ReviewedPly> = {}
      const walk = new Chess()
      const playedVerbose = chess.history({ verbose: true })
      for (let i = 0; i < playedVerbose.length; i += 1) {
        const beforeFen = walk.fen()
        const m = playedVerbose[i]
        const uci = `${m.from}${m.to}${m.promotion ?? ''}`
        const mover: PlayerColor = walk.turn() === 'w' ? 'white' : 'black'
        walk.move(m.san)
        const bookHit = findBookMove(beforeFen, uci)
        if (bookHit) {
          const neutral: EngineEval = {
            scoreCp: 0,
            mateIn: null,
            whiteWinProb: 0.5,
            bestMove: uci,
          }
          bookEntries[i + 1] = {
            ply: i + 1,
            san: m.san,
            uci,
            mover,
            classification: 'book',
            label: MOVE_CLASSIFICATION_META.book.label,
            bookName: bookHit.openingName,
            cpLoss: 0,
            evalBefore: neutral,
            evalAfter: { ...neutral, bestMove: null },
            bestMoveUci: uci,
            bestMoveSan: m.san,
          }
        }
      }
      setLiveMoveAnalyses(bookEntries)
    }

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
    if (engineId !== 'maia' && !isCached) {
      setDownloadMode('single')
      setPendingStartAfterDownload(true)
      setDownloadDialogOpen(true)
      return
    }
    void startNewGame()
  }

  function handleDownloaded() {
    if (downloadMode === 'single') {
      setCachedStatus({ key: activeCacheKey, cached: true })
    }
    void refreshCacheSummary()
    if (pendingStartAfterDownload) {
      setPendingStartAfterDownload(false)
      void startNewGame()
    }
  }

  function commitPlayerMove(from: Key, to: Key, promotion?: PromotionPiece) {
    const chess = chessRef.current
    try {
      const fenBefore = chess.fen()
      const fenHistoryBefore = buildFenHistory(chess.history())
      const legalBefore = getUciLegalMoves(chess)
      const isBlackBefore = chess.turn() === 'b'
      const knownEvalBefore = liveEval

      const move = chess.move(promotion ? { from, to, promotion } : { from, to })
      if (!move) {
        return
      }
      const playedUci = `${move.from}${move.to}${move.promotion ?? ''}`
      const nextPly = chess.history().length
      const moverColor: PlayerColor = playerColor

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

      const bookHit = liveAnalysisRef.current ? findBookMove(fenBefore, playedUci) : null
      if (liveAnalysisRef.current) {
        if (bookHit) {
          const baseEval: EngineEval = knownEvalBefore ?? {
            scoreCp: 0,
            mateIn: null,
            whiteWinProb: 0.5,
            bestMove: playedUci,
          }
          setLiveMoveAnalyses((prev) => {
            const cleaned: Record<number, ReviewedPly> = {}
            for (const [k, v] of Object.entries(prev)) {
              if (Number(k) < nextPly) {
                cleaned[Number(k)] = v
              }
            }
            cleaned[nextPly] = {
              ply: nextPly,
              san: move.san,
              uci: playedUci,
              mover: moverColor,
              classification: 'book',
              label: MOVE_CLASSIFICATION_META.book.label,
              bookName: bookHit.openingName,
              cpLoss: 0,
              evalBefore: baseEval,
              evalAfter: { ...baseEval, bestMove: null },
              bestMoveUci: playedUci,
              bestMoveSan: move.san,
            }
            return cleaned
          })
        } else if (chess.isCheckmate()) {
          const term = evaluateTerminalPosition(chess)!
          setLiveMoveAnalyses((prev) => ({
            ...prev,
            [nextPly]: {
              ply: nextPly,
              san: move.san,
              uci: playedUci,
              mover: moverColor,
              classification: 'best',
              label: MOVE_CLASSIFICATION_META.best.label,
              cpLoss: 0,
              evalBefore: knownEvalBefore ?? term,
              evalAfter: term,
              bestMoveUci: playedUci,
              bestMoveSan: move.san,
            },
          }))
        } else {
          setLiveMoveAnalyses((prev) => {
            const cleaned: Record<number, ReviewedPly> = {}
            for (const [k, v] of Object.entries(prev)) {
              if (Number(k) < nextPly) {
                cleaned[Number(k)] = v
              }
            }
            return cleaned
          })
        }
      }

      const status = getGameStatus(chess, null)
      if (!status.isOver) {
        const currentId = gameIdRef.current
        void requestEngineMove(currentId, nextPly, chess.fen(), {
          ply: nextPly,
          fenBefore,
          fenHistoryBefore,
          legalBefore,
          isBlackBefore,
          uci: playedUci,
          san: move.san,
          mover: moverColor,
          knownEvalBefore,
          isBook: Boolean(bookHit),
        })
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
    const remainingCount = hist.length
    setLiveMoveAnalyses((prevMap) => {
      const next: Record<number, ReviewedPly> = {}
      for (const [k, v] of Object.entries(prevMap)) {
        if (Number(k) <= remainingCount) {
          next[Number(k)] = v
        }
      }
      return next
    })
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
      fens.push(replay.fen())
      terminalEvals.push(evaluateTerminalPosition(replay))
    }

    const totalPositions = fens.length
    setReviewProgress({ done: 0, total: totalPositions })

    const evals: EngineEval[] = []

    try {
      for (let i = 0; i < totalPositions; i += 1) {
        if (reviewRunIdRef.current !== runId) {
          return
        }
        const term = terminalEvals[i]
        let posEval: EngineEval | null = term
        if (!posEval) {
          const sfCacheKey = `stockfish:${normalizeBookFen(fens[i])}`
          const cachedEval = evalCacheRef.current.get(sfCacheKey)
          if (cachedEval) {
            posEval = cachedEval
          } else {
            posEval = await getOrCreateStockfish().evaluatePosition(fens[i], {
              depth: 12,
              movetime: 200,
            })
            if (posEval) {
              evalCacheRef.current.set(sfCacheKey, posEval)
            }
          }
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
          fenBefore: fens[i],
        })
        reviewed.push({
          ply: i + 1,
          san: sans[i],
          uci: ucis[i],
          mover: movers[i],
          classification: result.classification,
          label: result.label,
          bookName: result.bookName,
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
    setLiveMoveAnalyses({})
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
    reviewStatus === 'done'
      ? displayedPly > 0
        ? reviewByPly.get(displayedPly) ?? null
        : null
      : liveAnalysisEnabled && displayedPly > 0
        ? liveMoveAnalyses[displayedPly] ?? null
        : null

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
    downloadMode === 'all-maia'
      ? MAIA_TOTAL_BYTES
      : downloadMode === 'all-engines'
        ? ALL_NEURAL_TOTAL_BYTES + STOCKFISH_TOTAL_BYTES
        : engineId === 'stockfish'
          ? STOCKFISH_TOTAL_BYTES
          : activeNeuralModel.sizeBytes
  const activeSizeMb = (activeDownloadBytes / 1_000_000).toFixed(1).replace('.', ',')

  const downloadTitle =
    downloadMode === 'all-maia'
      ? 'Baixar todos os modelos Maia (1100–1900)'
      : downloadMode === 'all-engines'
        ? 'Baixar todas as engines e modelos'
        : engineId === 'stockfish'
          ? 'Baixar engine Stockfish 19'
          : `Baixar modelo ${activeNeuralModel.name}`

  const downloadDescription =
    downloadMode === 'all-maia'
      ? `Todos os 9 modelos Maia (1100 a 1900 Elo, ~${activeSizeMb} MB) serão salvos no cache offline do navegador de uma só vez.`
      : downloadMode === 'all-engines'
        ? `Stockfish 19, todos os modelos Maia (1100–1900) e todas as redes Lc0 (~${activeSizeMb} MB ao todo) serão baixados para rodar 100% offline.`
        : engineId === 'stockfish'
          ? `O Stockfish 19 (~${activeSizeMb} MB) será baixado e guardado no cache do navegador para rodar localmente sem depender do servidor.`
          : `O modelo ${activeNeuralModel.name} (~${activeSizeMb} MB) será baixado e guardado no cache do navegador para rodar localmente via WebGPU/WASM.`

  const handleDownloadModel = useCallback(
    (onProgress: (p: { loaded: number; total: number; percent: number }) => void, signal: AbortSignal) => {
      if (downloadMode === 'all-maia') {
        return downloadAndCacheAllModels(MAIA_MODELS, false, onProgress, signal)
      }
      if (downloadMode === 'all-engines') {
        return downloadAndCacheAllModels(ALL_NEURAL_MODELS, true, onProgress, signal)
      }
      if (engineId === 'stockfish') {
        return downloadAndCacheStockfish(onProgress, signal)
      }
      return downloadAndCacheNeuralModel(activeNeuralModel, onProgress, signal)
    },
    [downloadMode, engineId, activeNeuralModel],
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
        {isCached === false && engineId !== 'maia' && (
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
                    setDownloadMode('single')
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
              <div className="cache-helper-row">
                <span className="muted-text mono">
                  Cache Maia: {maiaCachedCount}/{MAIA_MODELS.length}
                </span>
                {maiaCachedCount < MAIA_MODELS.length && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setDownloadMode('all-maia')
                      setPendingStartAfterDownload(false)
                      setDownloadDialogOpen(true)
                    }}
                  >
                    <DownloadIcon size={14} />
                    Baixar todos os Maia (~31 MB)
                  </button>
                )}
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

            <div className="setup-actions-stack">
              <button type="button" className="btn btn-primary" onClick={handleStartClick}>
                <PlayIcon size={16} />
                Iniciar partida
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={allEnginesCached}
                onClick={() => {
                  setDownloadMode('all-engines')
                  setPendingStartAfterDownload(false)
                  setDownloadDialogOpen(true)
                }}
              >
                <DownloadIcon size={14} />
                {allEnginesCached
                  ? 'Todas as engines em cache'
                  : 'Baixar tudo (Stockfish + Maia + Lc0)'}
              </button>
            </div>
          </div>
        ) : (
          <div className="panel">
            <div className="moves-header">
            <h2 className="panel-heading">Lances</h2>
            <div className="move-nav" role="group" aria-label="Navegar pelos lances">
              <button
                type="button"
                className="btn btn-sm"
                aria-pressed={liveAnalysisEnabled}
                onClick={() => setLiveAnalysisEnabled((v) => !v)}
                title="Analisar cada lance no tabuleiro (livro, melhor, excelente, erro)"
              >
                {liveAnalysisEnabled ? 'Análise: On' : 'Análise: Off'}
              </button>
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
              {selectedReviewedPly.classification === 'book' &&
                selectedReviewedPly.bookName && (
                  <span className="review-best-hint">{selectedReviewedPly.bookName}</span>
                )}
              {selectedReviewedPly.classification !== 'best' &&
                selectedReviewedPly.classification !== 'book' &&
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
                  const whiteReview =
                    reviewStatus === 'done'
                      ? reviewByPly.get(whitePly)
                      : liveAnalysisEnabled
                        ? liveMoveAnalyses[whitePly]
                        : undefined
                  const blackReview =
                    reviewStatus === 'done'
                      ? reviewByPly.get(blackPly)
                      : liveAnalysisEnabled
                        ? liveMoveAnalyses[blackPly]
                        : undefined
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
            {onOpenInAnalysis && (
              <button
                type="button"
                className="btn btn-sm"
                disabled={history.length === 0}
                onClick={() => onOpenInAnalysis(getCurrentPgn())}
              >
                <ActivityIcon size={15} />
                Abrir na Análise
              </button>
            )}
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
