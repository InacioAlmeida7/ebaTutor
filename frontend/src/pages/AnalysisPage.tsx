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
  ChevronsLeftIcon,
  ChevronsRightIcon,
  CloseIcon,
  CopyIcon,
  DownloadIcon,
  FlipVerticalIcon,
  GitBranchIcon,
  PauseIcon,
  PlayIcon,
  RefreshCwIcon,
  UploadIcon,
} from '../components/Icons'
import { OPENINGS } from '../data/openings'
import { findBookMove, normalizeBookFen } from '../data/openingBook'
import type { PlayerColor } from '../data/openings/types'
import { formatEvalLabel, type EngineEval, type MultiPvEval } from '../engine/evalTypes'
import { downloadAndCacheNeuralModel, isNeuralModelCached } from '../engine/neural/modelCache'
import {
  getLc0Model,
  getMaiaModel,
  LC0_MODELS,
  MAIA_RATINGS,
  type Lc0ModelId,
  type NeuralModelSpec,
} from '../engine/neural/models'
import { NeuralEngineClient } from '../engine/neural/neuralClient'
import { downloadAndCacheStockfish, isStockfishCached } from '../engine/stockfishCache'
import { StockfishClient } from '../engine/stockfishClient'
import { getRemainingEngineDelayMs, STOCKFISH_TOTAL_BYTES } from '../engine/stockfishConfig'
import {
  createAnalysisTree,
  createAnalysisTreeFromOpening,
  createAnalysisTreeFromPgnOrFen,
  DEFAULT_START_FEN,
  deleteFromNode,
  detectOpeningForPath,
  exportTreeToPgn,
  findVariationAnchorId,
  formatPvToSan,
  getPathToNode,
  goBack,
  goEnd,
  goForward,
  goStart,
  playMoveOnTree,
  promoteVariation,
  selectNode,
  type AnalysisNode,
  type AnalysisTree,
} from '../services/analysisTree'
import {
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
  type ReviewedPly,
  uciToSan,
} from '../services/gameReview'
import { classifyMoveSound, playChessSound, preloadSounds } from '../services/soundService'

export type SideControllerKind = 'manual' | 'stockfish' | 'maia' | 'lc0'

export interface SideConfig {
  kind: SideControllerKind
  rating: number
  maiaRating: number
  lc0ModelId: Lc0ModelId
}

interface AnalysisPageProps {
  initialPgn?: string | null
}

interface PendingDownloadTarget {
  kind: 'stockfish' | 'lc0'
  spec?: NeuralModelSpec
  label: string
  description: string
  sizeBytes: number
  afterDownload: 'duel' | 'step'
}

const DEFAULT_SIDE_CONFIG: SideConfig = {
  kind: 'manual',
  rating: 1500,
  maiaRating: 1500,
  lc0ModelId: 'lc0-10-4238',
}

function getUciLegalMoves(chess: Chess): string[] {
  return chess.moves({ verbose: true }).map((m) => `${m.from}${m.to}${m.promotion ?? ''}`)
}

function describeSideController(cfg: SideConfig): string {
  if (cfg.kind === 'manual') {
    return 'Manual'
  }
  if (cfg.kind === 'stockfish') {
    return `Stockfish ${cfg.rating}`
  }
  if (cfg.kind === 'maia') {
    return `Maia ${cfg.maiaRating}`
  }
  return getLc0Model(cfg.lc0ModelId).name
}

function buildMoveGrade(
  node: AnalysisNode,
  parentFen: string,
  evalBefore: EngineEval,
  evalAfter: EngineEval,
  isCheckmate: boolean,
): ReviewedPly {
  const result = classifyReviewedMove({
    playedUci: node.uci ?? '',
    bestMoveUci: evalBefore.bestMove,
    evalBefore,
    evalAfter,
    mover: node.mover ?? 'white',
    isCheckmate,
    fenBefore: parentFen,
  })
  return {
    ply: node.ply,
    san: node.san ?? '',
    uci: node.uci ?? '',
    mover: node.mover ?? 'white',
    classification: result.classification,
    label: result.label,
    bookName: result.bookName,
    cpLoss: result.cpLoss,
    evalBefore,
    evalAfter,
    bestMoveUci: evalBefore.bestMove,
    bestMoveSan: uciToSan(parentFen, evalBefore.bestMove),
  }
}

function buildBookGrade(node: AnalysisNode, openingName: string): ReviewedPly {
  const neutral: EngineEval = {
    scoreCp: 0,
    mateIn: null,
    whiteWinProb: 0.5,
    bestMove: node.uci,
  }
  return {
    ply: node.ply,
    san: node.san ?? '',
    uci: node.uci ?? '',
    mover: node.mover ?? 'white',
    classification: 'book',
    label: MOVE_CLASSIFICATION_META.book.label,
    bookName: openingName,
    cpLoss: 0,
    evalBefore: neutral,
    evalAfter: { ...neutral, bestMove: null },
    bestMoveUci: node.uci,
    bestMoveSan: node.san,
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

interface MainlinePairRow {
  moveNumber: number
  whiteNode: AnalysisNode | null
  blackNode: AnalysisNode | null
  variationStarts: AnalysisNode[]
}

function buildMainlinePairRows(
  tree: AnalysisTree,
  firstChildId: string | null,
): MainlinePairRow[] {
  const rows: MainlinePairRow[] = []
  let cursorId = firstChildId

  while (cursorId) {
    const node: AnalysisNode | undefined = tree.nodes[cursorId]
    if (!node || !node.parentId) {
      break
    }
    const parent = tree.nodes[node.parentId]
    const moveNumber = Number.parseInt(parent.fen.split(' ')[5] ?? '1', 10) || 1
    const altStarts: AnalysisNode[] = []
    for (let i = 1; i < parent.childrenIds.length; i += 1) {
      const sibling = tree.nodes[parent.childrenIds[i]]
      if (sibling) {
        altStarts.push(sibling)
      }
    }

    if (node.mover === 'white') {
      const nextMainId = node.childrenIds[0] ?? null
      const nextNode = nextMainId ? tree.nodes[nextMainId] : undefined
      let blackNode: AnalysisNode | null = null

      if (nextNode && nextNode.mover === 'black') {
        blackNode = nextNode
        for (let i = 1; i < node.childrenIds.length; i += 1) {
          const sibling = tree.nodes[node.childrenIds[i]]
          if (sibling) {
            altStarts.push(sibling)
          }
        }
        cursorId = nextNode.childrenIds[0] ?? null
      } else {
        for (let i = 1; i < node.childrenIds.length; i += 1) {
          const sibling = tree.nodes[node.childrenIds[i]]
          if (sibling) {
            altStarts.push(sibling)
          }
        }
        cursorId = null
      }

      rows.push({
        moveNumber,
        whiteNode: node,
        blackNode,
        variationStarts: altStarts,
      })
    } else {
      rows.push({
        moveNumber,
        whiteNode: null,
        blackNode: node,
        variationStarts: altStarts,
      })
      cursorId = node.childrenIds[0] ?? null
    }
  }

  return rows
}

function collectVariationChain(
  tree: AnalysisTree,
  startNode: AnalysisNode,
): { items: AnalysisNode[]; subBranches: AnalysisNode[] } {
  const items: AnalysisNode[] = []
  const subBranches: AnalysisNode[] = []
  let cursor: AnalysisNode | undefined = startNode

  while (cursor) {
    items.push(cursor)
    for (let i = 1; i < cursor.childrenIds.length; i += 1) {
      const alt = tree.nodes[cursor.childrenIds[i]]
      if (alt) {
        subBranches.push(alt)
      }
    }
    cursor = cursor.childrenIds[0] ? tree.nodes[cursor.childrenIds[0]] : undefined
  }

  return { items, subBranches }
}

function VariationBranchView({
  tree,
  startNode,
  nodeGrades,
  onSelectNode,
  depth = 0,
}: {
  tree: AnalysisTree
  startNode: AnalysisNode
  nodeGrades: Record<string, ReviewedPly>
  onSelectNode: (nodeId: string) => void
  depth?: number
}) {
  const { items, subBranches } = collectVariationChain(tree, startNode)

  return (
    <div
      className="analysis-variation-block"
      style={{ marginLeft: depth > 0 ? `${Math.min(depth, 3) * 10}px` : undefined }}
    >
      <div className="analysis-variation-row mono">
        <span className="analysis-variation-marker" aria-hidden="true">
          ↳
        </span>
        {items.map((node, idx) => {
          const parent = node.parentId ? tree.nodes[node.parentId] : undefined
          const moveNumber = parent
            ? Number.parseInt(parent.fen.split(' ')[5] ?? '1', 10) || 1
            : Math.ceil(node.ply / 2)
          const prefix =
            node.mover === 'white'
              ? `${moveNumber}.`
              : idx === 0
                ? `${moveNumber}...`
                : ''
          const grade = nodeGrades[node.id]
          const isActive = tree.currentId === node.id

          return (
            <button
              key={node.id}
              type="button"
              className={`analysis-variation-chip${isActive ? ' analysis-variation-chip--active' : ''}`}
              onClick={() => onSelectNode(node.id)}
            >
              {prefix ? <span className="move-num">{prefix}</span> : null}
              <span>{node.san}</span>
              {grade && (
                <span
                  className={`review-tag review-tag--${grade.classification}`}
                  title={grade.label}
                >
                  {MOVE_CLASSIFICATION_META[grade.classification].shortTag}
                </span>
              )}
            </button>
          )
        })}
      </div>
      {subBranches.map((sub) => (
        <VariationBranchView
          key={sub.id}
          tree={tree}
          startNode={sub}
          nodeGrades={nodeGrades}
          onSelectNode={onSelectNode}
          depth={depth + 1}
        />
      ))}
    </div>
  )
}

export function AnalysisPage({ initialPgn }: AnalysisPageProps) {
  const [tree, setTree] = useState<AnalysisTree>(() => {
    if (initialPgn) {
      const parsed = createAnalysisTreeFromPgnOrFen(initialPgn)
      if (parsed.tree) {
        return goEnd(parsed.tree)
      }
    }
    return createAnalysisTree()
  })

  const [orientation, setOrientation] = useState<PlayerColor>('white')
  const [motorEnabled, setMotorEnabled] = useState<boolean>(true)
  const [showArrows, setShowArrows] = useState<boolean>(true)
  const [multiPvCount, setMultiPvCount] = useState<1 | 2 | 3>(3)
  const [openingPreset, setOpeningPreset] = useState<string>('standard')
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null)
  const [boardSyncNonce, setBoardSyncNonce] = useState<number>(0)

  const [analyzing, setAnalyzing] = useState<boolean>(false)
  const [displayEval, setDisplayEval] = useState<EngineEval>({
    scoreCp: 0,
    mateIn: null,
    whiteWinProb: 0.5,
    bestMove: null,
  })
  const [liveMultiPv, setLiveMultiPv] = useState<MultiPvEval | null>(null)
  const [nodeGrades, setNodeGrades] = useState<Record<string, ReviewedPly>>({})

  const [whiteConfig, setWhiteConfig] = useState<SideConfig>({ ...DEFAULT_SIDE_CONFIG })
  const [blackConfig, setBlackConfig] = useState<SideConfig>({ ...DEFAULT_SIDE_CONFIG })
  const [matchDelayMs, setMatchDelayMs] = useState<number>(1300)
  const [duelRunning, setDuelRunning] = useState<boolean>(false)
  const [duelThinking, setDuelThinking] = useState<boolean>(false)
  const [engineError, setEngineError] = useState<string | null>(null)

  const [importDialogOpen, setImportDialogOpen] = useState<boolean>(false)
  const [importText, setImportText] = useState<string>('')
  const [importError, setImportError] = useState<string | null>(null)
  const [copiedKind, setCopiedKind] = useState<'fen' | 'pgn' | null>(null)
  const [downloadTarget, setDownloadTarget] = useState<PendingDownloadTarget | null>(null)

  const analyzerSfRef = useRef<StockfishClient | null>(null)
  const matchSfRef = useRef<StockfishClient | null>(null)
  const neuralRef = useRef<NeuralEngineClient | null>(null)

  const analysisTokenRef = useRef<number>(0)
  const matchTokenRef = useRef<number>(0)
  const matchTimerRef = useRef<number | null>(null)
  const copyTimerRef = useRef<number | null>(null)
  const importDialogRef = useRef<HTMLDialogElement | null>(null)
  const movesBoxRef = useRef<HTMLDivElement | null>(null)

  const evalCacheRef = useRef<Map<string, EngineEval>>(new Map())
  const multiPvCacheRef = useRef<Map<string, MultiPvEval>>(new Map())

  const treeRef = useRef<AnalysisTree>(tree)
  const duelRunningRef = useRef<boolean>(duelRunning)
  const whiteConfigRef = useRef<SideConfig>(whiteConfig)
  const blackConfigRef = useRef<SideConfig>(blackConfig)
  const matchDelayRef = useRef<number>(matchDelayMs)
  const nodeGradesRef = useRef<Record<string, ReviewedPly>>(nodeGrades)
  const liveMultiPvRef = useRef<MultiPvEval | null>(liveMultiPv)

  useEffect(() => {
    treeRef.current = tree
    duelRunningRef.current = duelRunning
    whiteConfigRef.current = whiteConfig
    blackConfigRef.current = blackConfig
    matchDelayRef.current = matchDelayMs
    nodeGradesRef.current = nodeGrades
    liveMultiPvRef.current = liveMultiPv
  }, [tree, duelRunning, whiteConfig, blackConfig, matchDelayMs, nodeGrades, liveMultiPv])

  useEffect(() => {
    const dlg = importDialogRef.current
    if (!dlg) {
      return
    }
    if (importDialogOpen && !dlg.open) {
      dlg.showModal()
    } else if (!importDialogOpen && dlg.open) {
      dlg.close()
    }
  }, [importDialogOpen])

  useEffect(() => {
    preloadSounds()
    return () => {
      analysisTokenRef.current += 1
      matchTokenRef.current += 1
      if (matchTimerRef.current !== null) {
        window.clearTimeout(matchTimerRef.current)
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
      analyzerSfRef.current?.dispose()
      analyzerSfRef.current = null
      matchSfRef.current?.dispose()
      matchSfRef.current = null
      neuralRef.current?.dispose()
      neuralRef.current = null
    }
  }, [])

  function getOrCreateAnalyzerSf(): StockfishClient {
    if (!analyzerSfRef.current) {
      analyzerSfRef.current = new StockfishClient()
    }
    return analyzerSfRef.current
  }

  function getOrCreateMatchSf(): StockfishClient {
    if (!matchSfRef.current) {
      matchSfRef.current = new StockfishClient()
    }
    return matchSfRef.current
  }

  function getOrCreateNeural(): NeuralEngineClient {
    if (!neuralRef.current) {
      neuralRef.current = new NeuralEngineClient()
    }
    return neuralRef.current
  }

  const stopMatchLoop = useCallback(() => {
    matchTokenRef.current += 1
    if (matchTimerRef.current !== null) {
      window.clearTimeout(matchTimerRef.current)
      matchTimerRef.current = null
    }
    matchSfRef.current?.stopSearch()
    neuralRef.current?.stopSearch()
    setDuelRunning(false)
    setDuelThinking(false)
  }, [])

  const currentNode = tree.nodes[tree.currentId] ?? tree.nodes[tree.rootId]
  const currentPath = useMemo(() => getPathToNode(tree, currentNode.id), [tree, currentNode.id])
  const chess = useMemo(() => new Chess(currentNode.fen), [currentNode.fen])
  const legalDests = useMemo(() => getLegalDests(chess), [chess])
  const activeTurn: PlayerColor = chess.turn() === 'w' ? 'white' : 'black'
  const gameStatus = useMemo(() => getGameStatus(chess, null), [chess])
  const checkColor: PlayerColor | false = chess.inCheck() ? activeTurn : false
  const topColor: PlayerColor = orientation === 'white' ? 'black' : 'white'
  const bottomColor: PlayerColor = orientation

  const pathSans = useMemo(
    () =>
      tree.initialFen === DEFAULT_START_FEN
        ? currentPath.map((n) => n.san).filter((s): s is string => Boolean(s))
        : [],
    [tree.initialFen, currentPath],
  )
  const material = useMemo(() => getCapturedMaterial(pathSans), [pathSans])
  const topCaptured = topColor === 'white' ? material.capturedByWhite : material.capturedByBlack
  const bottomCaptured = bottomColor === 'white' ? material.capturedByWhite : material.capturedByBlack
  const topAdv =
    topColor === 'white'
      ? Math.max(0, material.whiteAdvantage)
      : Math.max(0, -material.whiteAdvantage)
  const bottomAdv =
    bottomColor === 'white'
      ? Math.max(0, material.whiteAdvantage)
      : Math.max(0, -material.whiteAdvantage)

  const lastMove: [Key, Key] | undefined =
    currentNode.from && currentNode.to ? [currentNode.from, currentNode.to] : undefined

  const openingName = useMemo(() => detectOpeningForPath(currentPath), [currentPath])
  const variationAnchorId = useMemo(
    () => findVariationAnchorId(tree, currentNode.id),
    [tree, currentNode.id],
  )
  const currentGrade = currentNode.id !== tree.rootId ? nodeGrades[currentNode.id] ?? null : null

  const rootFirstChildId = tree.nodes[tree.rootId]?.childrenIds[0] ?? null
  const mainlineRows = useMemo(
    () => buildMainlinePairRows(tree, rootFirstChildId),
    [tree, rootFirstChildId],
  )
  const rootAlternativeStarts = useMemo(() => {
    const root = tree.nodes[tree.rootId]
    if (!root || root.childrenIds.length <= 1) {
      return []
    }
    return root.childrenIds
      .slice(1)
      .map((id) => tree.nodes[id])
      .filter((n): n is AnalysisNode => Boolean(n))
  }, [tree])

  // Continuous live Stockfish MultiPV analysis + move grading whenever position changes
  useEffect(() => {
    const targetNode = tree.nodes[tree.currentId]
    if (!targetNode) {
      return
    }

    const parentNode = targetNode.parentId ? tree.nodes[targetNode.parentId] : undefined
    const bookHit =
      parentNode && targetNode.uci ? findBookMove(parentNode.fen, targetNode.uci) : null

    if (!motorEnabled) {
      analysisTokenRef.current += 1
      analyzerSfRef.current?.stopSearch()
      if (parentNode && targetNode.uci && bookHit && !nodeGradesRef.current[targetNode.id]) {
        queueMicrotask(() => {
          setNodeGrades((prev) => ({
            ...prev,
            [targetNode.id]: buildBookGrade(targetNode, bookHit.openingName),
          }))
        })
      }
      return
    }

    const token = ++analysisTokenRef.current
    const targetChess = new Chess(targetNode.fen)
    const fenKey = normalizeBookFen(targetNode.fen)
    const terminal = evaluateTerminalPosition(targetChess)

    const gradeWithParentEval = (parentEval: EngineEval, afterEval: EngineEval) => {
      if (!parentNode || !targetNode.uci || bookHit) {
        return
      }
      const nextGrade = buildMoveGrade(
        targetNode,
        parentNode.fen,
        parentEval,
        afterEval,
        targetChess.isCheckmate(),
      )
      setNodeGrades((prev) => ({ ...prev, [targetNode.id]: nextGrade }))
    }

    const runAnalysis = async () => {
      try {
        if (parentNode && targetNode.uci && bookHit && !nodeGradesRef.current[targetNode.id]) {
          setNodeGrades((prev) => ({
            ...prev,
            [targetNode.id]: buildBookGrade(targetNode, bookHit.openingName),
          }))
        }
        const sf = getOrCreateAnalyzerSf()
        const parentFenKey = parentNode ? normalizeBookFen(parentNode.fen) : null
        let parentEval = parentFenKey ? evalCacheRef.current.get(parentFenKey) ?? null : null

        if (
          parentNode &&
          targetNode.uci &&
          !bookHit &&
          (!parentEval || !parentEval.bestMove)
        ) {
          parentEval = await sf.evaluatePosition(parentNode.fen, {
            depth: 10,
            movetime: 140,
          })
          if (analysisTokenRef.current !== token) {
            return
          }
          if (parentEval && parentFenKey) {
            evalCacheRef.current.set(parentFenKey, parentEval)
          }
        }

        if (terminal) {
          setDisplayEval(terminal)
          setLiveMultiPv({ primary: terminal, depth: 0, lines: [] })
          setAnalyzing(false)
          if (parentNode && targetNode.uci && !bookHit && parentEval) {
            gradeWithParentEval(parentEval, terminal)
          }
          return
        }

        const cacheKey = `${fenKey}:${multiPvCount}`
        const cached = multiPvCacheRef.current.get(cacheKey)
        if (cached) {
          setDisplayEval(cached.primary)
          setLiveMultiPv(cached)
          setAnalyzing(false)
          if (parentNode && targetNode.uci && !bookHit && parentEval) {
            gradeWithParentEval(parentEval, cached.primary)
          }
          return
        }

        setAnalyzing(true)
        const finalResult = await sf.analyzePosition(targetNode.fen, {
          depth: 14,
          movetime: 650,
          multiPv: multiPvCount,
          onUpdate: (snap) => {
            if (analysisTokenRef.current !== token) {
              return
            }
            setDisplayEval(snap.primary)
            setLiveMultiPv(snap)
            if (parentNode && targetNode.uci && !bookHit && parentEval) {
              gradeWithParentEval(parentEval, snap.primary)
            }
          },
        })

        if (analysisTokenRef.current !== token) {
          return
        }

        if (finalResult) {
          multiPvCacheRef.current.set(cacheKey, finalResult)
          evalCacheRef.current.set(fenKey, finalResult.primary)
          setDisplayEval(finalResult.primary)
          setLiveMultiPv(finalResult)
          if (parentNode && targetNode.uci && !bookHit && parentEval) {
            gradeWithParentEval(parentEval, finalResult.primary)
          }
        }
      } catch (err) {
        if (analysisTokenRef.current === token) {
          setEngineError(
            err instanceof Error ? err.message : 'Falha na análise contínua do Stockfish.',
          )
        }
      } finally {
        if (analysisTokenRef.current === token) {
          setAnalyzing(false)
        }
      }
    }

    void runAnalysis()
  }, [tree.currentId, tree.nodes, motorEnabled, multiPvCount])

  useEffect(() => {
    const box = movesBoxRef.current
    if (!box) {
      return
    }
    const active = box.querySelector('.move-cell--active, .analysis-variation-chip--active')
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({ block: 'nearest' })
    }
  }, [tree.currentId])

  const commitTreeMove = useCallback(
    (move: { from: Key; to: Key; promotion?: PromotionPiece } | string, isManual: boolean) => {
      if (isManual) {
        stopMatchLoop()
      }
      const applied = playMoveOnTree(treeRef.current, move)
      if (!applied) {
        return null
      }
      const afterChess = new Chess(applied.node.fen)
      playChessSound(
        classifyMoveSound(applied.verbose, afterChess.isCheckmate(), afterChess.inCheck()),
        { isCapture: Boolean(applied.verbose.captured) },
      )
      treeRef.current = applied.tree
      setTree(applied.tree)
      setPendingPromotion(null)
      setEngineError(null)
      return applied.node
    },
    [stopMatchLoop],
  )

  const applyNewTree = useCallback(
    (nextTree: AnalysisTree) => {
      stopMatchLoop()
      setPendingPromotion(null)
      setEngineError(null)
      setNodeGrades({})
      setLiveMultiPv(null)
      setDisplayEval({ scoreCp: 0, mateIn: null, whiteWinProb: 0.5, bestMove: null })
      treeRef.current = nextTree
      setTree(nextTree)
      setBoardSyncNonce((n) => n + 1)
    },
    [stopMatchLoop],
  )

  const handleSelectNode = useCallback(
    (nodeId: string) => {
      stopMatchLoop()
      setPendingPromotion(null)
      setTree((prev) => {
        const next = selectNode(prev, nodeId)
        treeRef.current = next
        return next
      })
    },
    [stopMatchLoop],
  )

  const navigateWith = useCallback(
    (transform: (t: AnalysisTree) => AnalysisTree) => {
      stopMatchLoop()
      setPendingPromotion(null)
      setTree((prev) => {
        const next = transform(prev)
        treeRef.current = next
        return next
      })
    },
    [stopMatchLoop],
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (importDialogOpen || downloadTarget) {
        return
      }
      const tag = (document.activeElement as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        navigateWith(goBack)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        navigateWith(goForward)
      } else if (event.key === 'Home') {
        event.preventDefault()
        navigateWith(goStart)
      } else if (event.key === 'End') {
        event.preventDefault()
        navigateWith(goEnd)
      } else if (event.key === 'f' || event.key === 'F') {
        setOrientation((o) => (o === 'white' ? 'black' : 'white'))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [downloadTarget, importDialogOpen, navigateWith])

  async function findMissingCacheTarget(
    configs: SideConfig[],
    afterDownload: 'duel' | 'step',
  ): Promise<PendingDownloadTarget | null> {
    for (const cfg of configs) {
      if (cfg.kind === 'stockfish') {
        const cached = await isStockfishCached()
        if (!cached) {
          return {
            kind: 'stockfish',
            label: 'Stockfish 19 WASM',
            description:
              'Para o duelo com Stockfish sem atrasos de rede, o motor (~1,9 MB) será salvo no cache offline do navegador.',
            sizeBytes: STOCKFISH_TOTAL_BYTES,
            afterDownload,
          }
        }
      } else if (cfg.kind === 'lc0') {
        const spec = getLc0Model(cfg.lc0ModelId)
        const cached = await isNeuralModelCached(spec)
        if (!cached) {
          return {
            kind: 'lc0',
            spec,
            label: spec.name,
            description: `${spec.description}. O arquivo ONNX será salvo localmente no cache do navegador.`,
            sizeBytes: spec.sizeBytes,
            afterDownload,
          }
        }
      }
    }
    return null
  }

  const executeSideEngineMove = useCallback(
    async (sideCfg: SideConfig, preferAnalyzerHint: boolean): Promise<boolean> => {
      const node = treeRef.current.nodes[treeRef.current.currentId]
      if (!node) {
        return false
      }
      const posChess = new Chess(node.fen)
      if (posChess.isGameOver()) {
        return false
      }
      const path = getPathToNode(treeRef.current, node.id)
      const fenHistory = path.map((n) => n.fen)
      const legalMoves = getUciLegalMoves(posChess)
      const isBlack = posChess.turn() === 'b'

      let chosenUci: string | null = null
      if (sideCfg.kind === 'manual') {
        if (preferAnalyzerHint && liveMultiPvRef.current?.primary.bestMove) {
          chosenUci = liveMultiPvRef.current.primary.bestMove
        } else {
          const res = await getOrCreateMatchSf().getBestMoveWithEval(node.fen, 2200)
          chosenUci = res.move
        }
      } else if (sideCfg.kind === 'stockfish') {
        const res = await getOrCreateMatchSf().getBestMoveWithEval(node.fen, sideCfg.rating)
        chosenUci = res.move
      } else if (sideCfg.kind === 'maia') {
        const spec = getMaiaModel(sideCfg.maiaRating)
        const res = await getOrCreateNeural().getBestMoveWithEval(
          spec,
          fenHistory,
          legalMoves,
          isBlack,
        )
        chosenUci = res.move
      } else {
        const spec = getLc0Model(sideCfg.lc0ModelId)
        const res = await getOrCreateNeural().getBestMoveWithEval(
          spec,
          fenHistory,
          legalMoves,
          isBlack,
        )
        chosenUci = res.move
      }

      if (!chosenUci) {
        return false
      }

      const appliedNode = commitTreeMove(chosenUci, false)
      return Boolean(appliedNode)
    },
    [commitTreeMove],
  )

  const runDuelLoop = useCallback(async () => {
    const token = ++matchTokenRef.current
    setDuelRunning(true)
    duelRunningRef.current = true
    setEngineError(null)

    while (duelRunningRef.current && matchTokenRef.current === token) {
      const node = treeRef.current.nodes[treeRef.current.currentId]
      if (!node) {
        break
      }
      const posChess = new Chess(node.fen)
      if (posChess.isGameOver()) {
        break
      }
      const turnColor: PlayerColor = posChess.turn() === 'w' ? 'white' : 'black'
      const sideCfg =
        turnColor === 'white' ? whiteConfigRef.current : blackConfigRef.current
      if (sideCfg.kind === 'manual') {
        break
      }

      setDuelThinking(true)
      const startedAt = performance.now()
      try {
        const nodeBefore = node.id
        const resChess = new Chess(node.fen)
        const fenHistory = getPathToNode(treeRef.current, node.id).map((n) => n.fen)
        const legalMoves = getUciLegalMoves(resChess)
        const isBlack = resChess.turn() === 'b'

        let chosenUci: string | null = null
        if (sideCfg.kind === 'stockfish') {
          const res = await getOrCreateMatchSf().getBestMoveWithEval(node.fen, sideCfg.rating)
          chosenUci = res.move
        } else if (sideCfg.kind === 'maia') {
          const res = await getOrCreateNeural().getBestMoveWithEval(
            getMaiaModel(sideCfg.maiaRating),
            fenHistory,
            legalMoves,
            isBlack,
          )
          chosenUci = res.move
        } else {
          const res = await getOrCreateNeural().getBestMoveWithEval(
            getLc0Model(sideCfg.lc0ModelId),
            fenHistory,
            legalMoves,
            isBlack,
          )
          chosenUci = res.move
        }

        if (!duelRunningRef.current || matchTokenRef.current !== token) {
          break
        }
        if (!chosenUci || treeRef.current.currentId !== nodeBefore) {
          break
        }

        const remainingMs = getRemainingEngineDelayMs(
          performance.now() - startedAt,
          matchDelayRef.current,
        )
        if (remainingMs > 0) {
          await new Promise<void>((resolve) => {
            matchTimerRef.current = window.setTimeout(() => {
              matchTimerRef.current = null
              resolve()
            }, remainingMs)
          })
          if (!duelRunningRef.current || matchTokenRef.current !== token) {
            break
          }
          if (treeRef.current.currentId !== nodeBefore) {
            break
          }
        }

        const nextNode = commitTreeMove(chosenUci, false)
        if (!nextNode) {
          break
        }
      } catch (err) {
        if (matchTokenRef.current === token) {
          setEngineError(
            err instanceof Error ? err.message : 'Erro durante o duelo de engines.',
          )
        }
        break
      } finally {
        if (matchTokenRef.current === token) {
          setDuelThinking(false)
        }
      }
    }

    if (matchTokenRef.current === token) {
      duelRunningRef.current = false
      setDuelRunning(false)
      setDuelThinking(false)
    }
  }, [commitTreeMove])

  async function handleToggleDuel() {
    if (duelRunning) {
      stopMatchLoop()
      return
    }
    if (whiteConfig.kind === 'manual' && blackConfig.kind === 'manual') {
      setEngineError('Escolha pelo menos uma engine (Stockfish, Maia ou Lc0) para iniciar o duelo.')
      return
    }
    if (gameStatus.isOver) {
      setEngineError('A posição atual já terminou. Volte um lance ou reinicie o tabuleiro.')
      return
    }
    const currentTurnCfg = activeTurn === 'white' ? whiteConfig : blackConfig
    if (currentTurnCfg.kind === 'manual') {
      setEngineError(
        `É a vez das ${activeTurn === 'white' ? 'Brancas' : 'Pretas'} (Manual). Faça o lance no tabuleiro ou selecione uma engine.`,
      )
      return
    }
    setEngineError(null)
    const missing = await findMissingCacheTarget([whiteConfig, blackConfig], 'duel')
    if (missing) {
      setDownloadTarget(missing)
      return
    }
    void runDuelLoop()
  }

  async function handleStepEngineMove() {
    stopMatchLoop()
    if (gameStatus.isOver) {
      return
    }
    setEngineError(null)
    const activeSideCfg = activeTurn === 'white' ? whiteConfig : blackConfig
    const missing = await findMissingCacheTarget([activeSideCfg], 'step')
    if (missing) {
      setDownloadTarget(missing)
      return
    }
    setDuelThinking(true)
    try {
      await executeSideEngineMove(activeSideCfg, true)
    } catch (err) {
      setEngineError(err instanceof Error ? err.message : 'Erro ao executar lance da engine.')
    } finally {
      setDuelThinking(false)
    }
  }

  function handleBoardMove(from: Key, to: Key) {
    if (isPromotionMove(chess, from, to)) {
      stopMatchLoop()
      setPendingPromotion({ from, to, color: activeTurn })
      return
    }
    commitTreeMove({ from, to }, true)
  }

  function handleSelectPromotion(piece: PromotionPiece) {
    if (!pendingPromotion) {
      return
    }
    commitTreeMove({ from: pendingPromotion.from, to: pendingPromotion.to, promotion: piece }, true)
  }

  function handlePresetSelect(presetId: 'free' | 'maia-vs-sf' | 'maia-vs-lc0') {
    stopMatchLoop()
    setEngineError(null)
    if (presetId === 'free') {
      setWhiteConfig({ ...DEFAULT_SIDE_CONFIG })
      setBlackConfig({ ...DEFAULT_SIDE_CONFIG })
    } else if (presetId === 'maia-vs-sf') {
      setWhiteConfig({ ...DEFAULT_SIDE_CONFIG, kind: 'maia', maiaRating: 1500 })
      setBlackConfig({ ...DEFAULT_SIDE_CONFIG, kind: 'stockfish', rating: 1500 })
    } else {
      setWhiteConfig({ ...DEFAULT_SIDE_CONFIG, kind: 'maia', maiaRating: 1700 })
      setBlackConfig({ ...DEFAULT_SIDE_CONFIG, kind: 'lc0', lc0ModelId: 'lc0-10-4238' })
    }
  }

  function handleCopyText(kind: 'fen' | 'pgn') {
    const text = kind === 'fen' ? currentNode.fen : exportTreeToPgn(tree)
    navigator.clipboard?.writeText(text).catch(() => undefined)
    setCopiedKind(kind)
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
    }
    copyTimerRef.current = window.setTimeout(() => setCopiedKind(null), 1800)
  }

  function handleConfirmImport() {
    const parsed = createAnalysisTreeFromPgnOrFen(importText)
    if (!parsed.tree) {
      setImportError(parsed.error)
      return
    }
    setImportError(null)
    setImportDialogOpen(false)
    setOpeningPreset('standard')
    applyNewTree(goEnd(parsed.tree))
  }

  const boardArrows = useMemo<DrawShape[]>(() => {
    if (!showArrows || !motorEnabled || gameStatus.isOver || !liveMultiPv) {
      return []
    }
    const shapes: DrawShape[] = []
    const line1Move = liveMultiPv.lines[0]?.pvUci[0] ?? liveMultiPv.primary.bestMove
    if (line1Move && line1Move.length >= 4) {
      shapes.push({
        orig: line1Move.slice(0, 2) as Key,
        dest: line1Move.slice(2, 4) as Key,
        brush: 'demo',
      })
    }
    if (multiPvCount >= 2 && liveMultiPv.lines[1]?.pvUci[0]) {
      const line2Move = liveMultiPv.lines[1].pvUci[0]
      if (line2Move.length >= 4 && line2Move !== line1Move) {
        shapes.push({
          orig: line2Move.slice(0, 2) as Key,
          dest: line2Move.slice(2, 4) as Key,
          brush: 'blue',
        })
      }
    }
    return shapes
  }, [showArrows, motorEnabled, gameStatus.isOver, liveMultiPv, multiPvCount])

  const activeMoveBadge: MoveBadge | null =
    currentGrade && currentNode.to
      ? {
          square: currentNode.to,
          classification: currentGrade.classification,
          shortTag: MOVE_CLASSIFICATION_META[currentGrade.classification].shortTag,
          label: currentGrade.label,
        }
      : null

  const currentMovePrefix = (() => {
    if (!currentNode.parentId || !currentNode.san) {
      return ''
    }
    const parent = tree.nodes[currentNode.parentId]
    const moveNumber = Number.parseInt(parent.fen.split(' ')[5] ?? '1', 10) || 1
    return currentNode.mover === 'white'
      ? `${moveNumber}. ${currentNode.san}`
      : `${moveNumber}... ${currentNode.san}`
  })()

  return (
    <section className="workspace-grid" aria-label="Tabuleiro de Análise">
      <div className="board-column">
        <div className="player-bar">
          <div className="player-meta">
            <span className="player-name">
              <span className={`color-swatch ${topColor}`} aria-hidden="true" />
              {topColor === 'white' ? 'Brancas' : 'Pretas'} ·{' '}
              {describeSideController(topColor === 'white' ? whiteConfig : blackConfig)}
            </span>
            <CapturedPiecesStrip
              pieces={topCaptured}
              pieceColor={bottomColor}
              advantage={topAdv}
            />
          </div>
          <span className="player-status">
            {duelThinking && activeTurn === topColor ? 'Calculando lance…' : ''}
          </span>
        </div>

        <div className="board-with-eval">
          <EvalBar
            evalData={displayEval}
            orientation={orientation}
            loading={motorEnabled && analyzing}
          />
          <ChessBoard
            fen={currentNode.fen}
            orientation={orientation}
            turnColor={activeTurn}
            dests={legalDests}
            movableColor={activeTurn}
            lastMove={lastMove}
            check={checkColor}
            drawableShapes={boardArrows}
            moveBadge={activeMoveBadge}
            viewOnly={Boolean(pendingPromotion)}
            syncNonce={boardSyncNonce}
            onMove={handleBoardMove}
            pendingPromotion={pendingPromotion}
            onSelectPromotion={handleSelectPromotion}
            onCancelPromotion={() => setPendingPromotion(null)}
          />
        </div>

        <div className="player-bar">
          <div className="player-meta">
            <span className="player-name">
              <span className={`color-swatch ${bottomColor}`} aria-hidden="true" />
              {bottomColor === 'white' ? 'Brancas' : 'Pretas'} ·{' '}
              {describeSideController(bottomColor === 'white' ? whiteConfig : blackConfig)}
            </span>
            <CapturedPiecesStrip
              pieces={bottomCaptured}
              pieceColor={topColor}
              advantage={bottomAdv}
            />
          </div>
          <span className="player-status">
            {gameStatus.isOver
              ? gameStatus.reasonLabel
              : duelThinking && activeTurn === bottomColor
                ? 'Calculando lance…'
                : duelRunning
                  ? 'Duelo ativo'
                  : `Vez das ${activeTurn === 'white' ? 'Brancas' : 'Pretas'}`}
          </span>
        </div>
      </div>

      <div className="panel-column">
        {engineError && (
          <div className="notice notice-error" role="alert">
            <AlertCircleIcon className="notice-icon" />
            <span>{engineError}</span>
          </div>
        )}

        {/* Card 1: Engine MultiPV Analysis & Move Verdict */}
        <div className="panel" aria-label="Análise ao vivo">
          <div className="moves-header">
            <h1 className="panel-heading" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <ActivityIcon size={17} />
              Análise ao vivo
            </h1>
            <span className="muted-text mono">
              {motorEnabled
                ? analyzing
                  ? 'Analisando…'
                  : liveMultiPv
                    ? `Prof. ${liveMultiPv.depth}`
                    : 'Pronto'
                : 'Motor pausado'}
            </span>
          </div>

          <div className="btn-row">
            <button
              type="button"
              className="btn btn-sm"
              aria-pressed={motorEnabled}
              onClick={() => {
                setMotorEnabled((prev) => {
                  if (prev) {
                    setAnalyzing(false)
                  }
                  return !prev
                })
              }}
            >
              Motor: {motorEnabled ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              aria-pressed={showArrows}
              disabled={!motorEnabled}
              onClick={() => setShowArrows((v) => !v)}
            >
              Setas: {showArrows ? 'On' : 'Off'}
            </button>
            <div className="segmented analysis-lines-toggle" role="group" aria-label="Quantidade de linhas">
              {([1, 2, 3] as const).map((count) => (
                <button
                  key={count}
                  type="button"
                  className="segmented-btn"
                  aria-pressed={multiPvCount === count}
                  onClick={() => setMultiPvCount(count)}
                >
                  {count} {count === 1 ? 'linha' : 'linhas'}
                </button>
              ))}
            </div>
          </div>

          <div className="analysis-opening-bar">
            <span className="muted-text">Abertura:</span>{' '}
            <strong>{openingName ?? (currentNode.ply === 0 ? 'Posição inicial' : 'Análise livre')}</strong>
          </div>

          {currentGrade && currentMovePrefix && (
            <div
              className={`review-move-banner review-move-banner--${currentGrade.classification}`}
              aria-live="polite"
            >
              <div className="review-move-top">
                <div className="review-move-main">
                  <strong className="mono">{currentMovePrefix}</strong>
                  <span>— {currentGrade.label}</span>
                </div>
              </div>
              {currentGrade.classification === 'book' && currentGrade.bookName && (
                <span className="review-best-hint">{currentGrade.bookName}</span>
              )}
              {currentGrade.classification !== 'best' &&
                currentGrade.classification !== 'book' &&
                currentGrade.bestMoveSan && (
                  <span className="review-best-hint">
                    Melhor lance: <strong className="mono">{currentGrade.bestMoveSan}</strong>
                  </span>
                )}
            </div>
          )}

          {motorEnabled && (
            <div className="analysis-pv-list" aria-label="Linhas recomendadas pela engine">
              {gameStatus.isOver ? (
                <p className="muted-text">{gameStatus.reasonLabel}</p>
              ) : liveMultiPv && liveMultiPv.lines.length > 0 ? (
                liveMultiPv.lines.map((line) => {
                  const firstUci = line.pvUci[0]
                  const sanMoves = formatPvToSan(currentNode.fen, line.pvUci, 7)
                  const scoreText = formatEvalLabel({
                    scoreCp: line.scoreCp,
                    mateIn: line.mateIn,
                    whiteWinProb: line.whiteWinProb,
                    bestMove: firstUci ?? null,
                  })
                  return (
                    <button
                      key={line.multipv}
                      type="button"
                      className="analysis-pv-row"
                      disabled={!firstUci}
                      onClick={() => {
                        if (firstUci) {
                          commitTreeMove(firstUci, true)
                        }
                      }}
                      title="Clique para jogar esta linha no tabuleiro"
                    >
                      <span className="analysis-pv-eval mono">{scoreText}</span>
                      <span className="analysis-pv-moves mono">
                        {sanMoves || firstUci || '—'}
                      </span>
                    </button>
                  )
                })
              ) : (
                <p className="muted-text">Calculando variantes com Stockfish…</p>
              )}
            </div>
          )}
        </div>

        {/* Card 2: Move Tree, Branches & Position Tools */}
        <div className="panel" aria-label="Lances e variantes">
          <div className="moves-header">
            <h2 className="panel-heading">Lances & variantes</h2>
            <div className="move-nav" role="group" aria-label="Navegação na árvore de lances">
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Ir para o início"
                disabled={currentNode.id === tree.rootId}
                onClick={() => navigateWith(goStart)}
              >
                <ChevronsLeftIcon size={15} />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Lance anterior"
                disabled={!currentNode.parentId}
                onClick={() => navigateWith(goBack)}
              >
                <ChevronLeftIcon size={15} />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Próximo lance"
                disabled={currentNode.childrenIds.length === 0}
                onClick={() => navigateWith(goForward)}
              >
                <ChevronRightIcon size={15} />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Ir para o fim da linha principal"
                disabled={currentNode.childrenIds.length === 0}
                onClick={() => navigateWith(goEnd)}
              >
                <ChevronsRightIcon size={15} />
              </button>
            </div>
          </div>

          <div ref={movesBoxRef} className="moves-box analysis-tree-box" aria-label="Árvore de lances">
            {mainlineRows.length === 0 && rootAlternativeStarts.length === 0 ? (
              <p className="muted-text">
                Movimente Brancas e Pretas livremente no tabuleiro ou inicie um duelo abaixo.
              </p>
            ) : (
              <div className="analysis-tree-list">
                {rootAlternativeStarts.map((alt) => (
                  <VariationBranchView
                    key={alt.id}
                    tree={tree}
                    startNode={alt}
                    nodeGrades={nodeGrades}
                    onSelectNode={handleSelectNode}
                  />
                ))}
                {mainlineRows.map((row) => {
                  const whiteGrade = row.whiteNode ? nodeGrades[row.whiteNode.id] : undefined
                  const blackGrade = row.blackNode ? nodeGrades[row.blackNode.id] : undefined

                  return (
                    <div key={`${row.moveNumber}-${row.whiteNode?.id ?? row.blackNode?.id}`}>
                      <div className="moves-grid mono">
                        <span className="move-num">{row.moveNumber}.</span>
                        {row.whiteNode ? (
                          <button
                            type="button"
                            className={`move-cell${tree.currentId === row.whiteNode.id ? ' move-cell--active' : ''}`}
                            onClick={() => handleSelectNode(row.whiteNode!.id)}
                          >
                            <span>{row.whiteNode.san}</span>
                            {whiteGrade && (
                              <span
                                className={`review-tag review-tag--${whiteGrade.classification}`}
                                title={whiteGrade.label}
                              >
                                {MOVE_CLASSIFICATION_META[whiteGrade.classification].shortTag}
                              </span>
                            )}
                          </button>
                        ) : (
                          <span className="move-num">…</span>
                        )}
                        {row.blackNode ? (
                          <button
                            type="button"
                            className={`move-cell${tree.currentId === row.blackNode.id ? ' move-cell--active' : ''}`}
                            onClick={() => handleSelectNode(row.blackNode!.id)}
                          >
                            <span>{row.blackNode.san}</span>
                            {blackGrade && (
                              <span
                                className={`review-tag review-tag--${blackGrade.classification}`}
                                title={blackGrade.label}
                              >
                                {MOVE_CLASSIFICATION_META[blackGrade.classification].shortTag}
                              </span>
                            )}
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>
                      {row.variationStarts.map((alt) => (
                        <VariationBranchView
                          key={alt.id}
                          tree={tree}
                          startNode={alt}
                          nodeGrades={nodeGrades}
                          onSelectNode={handleSelectNode}
                        />
                      ))}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {(variationAnchorId || currentNode.id !== tree.rootId) && (
            <div className="btn-row">
              {variationAnchorId && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => navigateWith((t) => promoteVariation(t, currentNode.id))}
                >
                  <GitBranchIcon size={15} />
                  Promover variante
                </button>
              )}
              {currentNode.id !== tree.rootId && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => navigateWith((t) => deleteFromNode(t, currentNode.id))}
                >
                  <CloseIcon size={15} />
                  Excluir daqui
                </button>
              )}
            </div>
          )}

          <div className="field-group">
            <label className="field-label" htmlFor="analysis-opening-preset">
              Posição base
            </label>
            <select
              id="analysis-opening-preset"
              className="select-input"
              value={openingPreset}
              onChange={(e) => {
                const nextId = e.target.value
                setOpeningPreset(nextId)
                applyNewTree(createAnalysisTreeFromOpening(nextId))
              }}
            >
              <option value="standard">Posição inicial padrão</option>
              {OPENINGS.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.name} ({op.playerColor === 'white' ? 'Brancas' : 'Pretas'})
                </option>
              ))}
            </select>
          </div>

          <div className="btn-row">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setOpeningPreset('standard')
                applyNewTree(createAnalysisTree())
              }}
            >
              <RefreshCwIcon size={15} />
              Reiniciar
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
            >
              <FlipVerticalIcon size={15} />
              Virar
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setImportError(null)
                setImportDialogOpen(true)
              }}
            >
              <UploadIcon size={15} />
              Importar FEN/PGN
            </button>
            <button type="button" className="btn btn-sm" onClick={() => handleCopyText('fen')}>
              {copiedKind === 'fen' ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
              {copiedKind === 'fen' ? 'FEN copiado' : 'Copiar FEN'}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => handleCopyText('pgn')}>
              {copiedKind === 'pgn' ? <CheckIcon size={15} /> : <DownloadIcon size={15} />}
              {copiedKind === 'pgn' ? 'PGN copiado' : 'Copiar PGN'}
            </button>
          </div>
        </div>

        {/* Card 3: Engine vs Engine Duel */}
        <div className="panel" aria-label="Duelo de Engines">
          <div className="moves-header">
            <h2 className="panel-heading">Duelo de Engines</h2>
            <span className="muted-text mono">{duelRunning ? 'Em andamento' : 'Pronto'}</span>
          </div>

          <div className="duel-presets">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => handlePresetSelect('free')}
            >
              Livre
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => handlePresetSelect('maia-vs-sf')}
            >
              Maia 1500 × Stockfish 1500
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => handlePresetSelect('maia-vs-lc0')}
            >
              Maia 1700 × Lc0
            </button>
          </div>

          <div className="duel-grid">
            {(
              [
                {
                  color: 'white',
                  label: 'Brancas',
                  cfg: whiteConfig,
                  setCfg: setWhiteConfig,
                },
                {
                  color: 'black',
                  label: 'Pretas',
                  cfg: blackConfig,
                  setCfg: setBlackConfig,
                },
              ] as const
            ).map(({ color, label, cfg, setCfg }) => (
              <div key={color} className="duel-side-box">
                <div className="field-label">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span className={`color-swatch ${color}`} aria-hidden="true" />
                    {label}
                  </span>
                </div>
                <select
                  aria-label={`Controlador das ${label}`}
                  className="select-input"
                  value={cfg.kind}
                  disabled={duelRunning}
                  onChange={(e) =>
                    setCfg((prev) => ({
                      ...prev,
                      kind: e.target.value as SideControllerKind,
                    }))
                  }
                >
                  <option value="manual">Manual (Você)</option>
                  <option value="stockfish">Stockfish</option>
                  <option value="maia">Maia Chess</option>
                  <option value="lc0">Lc0</option>
                </select>

                {cfg.kind === 'stockfish' && (
                  <div className="field-group">
                    <div className="field-label">
                      <span className="muted-text">Rating</span>
                      <span className="mono">{cfg.rating}</span>
                    </div>
                    <input
                      aria-label={`Rating Stockfish das ${label}`}
                      className="range-input"
                      type="range"
                      min={800}
                      max={3000}
                      step={50}
                      disabled={duelRunning}
                      value={cfg.rating}
                      onChange={(e) =>
                        setCfg((prev) => ({ ...prev, rating: Number(e.target.value) }))
                      }
                    />
                  </div>
                )}

                {cfg.kind === 'maia' && (
                  <select
                    aria-label={`Rating Maia das ${label}`}
                    className="select-input"
                    value={cfg.maiaRating}
                    disabled={duelRunning}
                    onChange={(e) =>
                      setCfg((prev) => ({
                        ...prev,
                        maiaRating: Number(e.target.value),
                      }))
                    }
                  >
                    {MAIA_RATINGS.map((r) => (
                      <option key={r} value={r}>
                        Maia {r}
                      </option>
                    ))}
                  </select>
                )}

                {cfg.kind === 'lc0' && (
                  <select
                    aria-label={`Rede Lc0 das ${label}`}
                    className="select-input"
                    value={cfg.lc0ModelId}
                    disabled={duelRunning}
                    onChange={(e) =>
                      setCfg((prev) => ({
                        ...prev,
                        lc0ModelId: e.target.value as Lc0ModelId,
                      }))
                    }
                  >
                    {LC0_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </div>

          <div className="duel-controls">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void handleToggleDuel()}
            >
              {duelRunning ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
              {duelRunning ? 'Pausar duelo' : 'Iniciar duelo'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={gameStatus.isOver || duelThinking || duelRunning}
              onClick={() => void handleStepEngineMove()}
            >
              Lance da engine
            </button>
            <select
              aria-label="Ritmo entre lances do duelo"
              className="select-input analysis-delay-select"
              value={matchDelayMs}
              onChange={(e) => setMatchDelayMs(Number(e.target.value))}
            >
              <option value={800}>0,8s / lance</option>
              <option value={1300}>1,3s / lance</option>
              <option value={2000}>2,0s / lance</option>
            </select>
          </div>
        </div>
      </div>

      {/* FEN / PGN Import Modal */}
      <dialog
        ref={importDialogRef}
        className="modal-dialog"
        aria-labelledby="import-dialog-title"
        onCancel={(e) => {
          e.preventDefault()
          setImportDialogOpen(false)
        }}
      >
        <div className="modal-header">
          <h2 id="import-dialog-title" className="modal-title">
            Importar FEN ou PGN
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Fechar"
            onClick={() => setImportDialogOpen(false)}
          >
            <CloseIcon size={16} />
          </button>
        </div>
        <div className="modal-body">
          <p>Cole abaixo uma string FEN ou um PGN completo para abrir na árvore de análise:</p>
          <textarea
            className="analysis-textarea mono"
            rows={5}
            placeholder="Ex: 1. e4 e5 2. Nf3 Nc6 3. Bc4 ou FEN..."
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
          />
          {importError && <span className="review-tag--blunder">{importError}</span>}
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setImportDialogOpen(false)}
          >
            Cancelar
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleConfirmImport}>
            Carregar posição
          </button>
        </div>
      </dialog>

      {/* Engine / Lc0 Download Dialog */}
      <EngineDownloadDialog
        open={Boolean(downloadTarget)}
        title={downloadTarget ? `Baixar ${downloadTarget.label}` : 'Baixar engine'}
        description={downloadTarget?.description ?? ''}
        sizeBytes={downloadTarget?.sizeBytes ?? STOCKFISH_TOTAL_BYTES}
        onDownload={async (onProgress, signal) => {
          if (!downloadTarget) {
            return
          }
          if (downloadTarget.kind === 'stockfish') {
            await downloadAndCacheStockfish(onProgress, signal)
          } else if (downloadTarget.spec) {
            await downloadAndCacheNeuralModel(downloadTarget.spec, onProgress, signal)
          }
        }}
        onClose={() => setDownloadTarget(null)}
        onDownloaded={() => {
          const pending = downloadTarget
          setDownloadTarget(null)
          if (!pending) {
            return
          }
          if (pending.afterDownload === 'duel') {
            void handleToggleDuel()
          } else {
            void handleStepEngineMove()
          }
        }}
      />
    </section>
  )
}
