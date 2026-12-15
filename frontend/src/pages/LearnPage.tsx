import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import type { DrawShape } from 'chessground/draw'
import type { Key } from 'chessground/types'
import { ChessBoard } from '../components/ChessBoard'
import { EbaTutorCard } from '../components/EbaTutorCard'
import {
  AlertCircleIcon,
  BookOpenIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LightbulbIcon,
  LockIcon,
  PlayIcon,
  RefreshCwIcon,
} from '../components/Icons'
import { getOpeningById, OPENINGS } from '../data/openings'
import type { OpeningDefinition, OpeningLine, PlayerColor } from '../data/openings/types'
import { getLegalDests, LEARN_REPLY_DELAY_MS } from '../services/chessHelpers'
import {
  getEbaDemoIntro,
  getEbaMoveExplanation,
  getEbaPracticeMessage,
  getEbaResultMessage,
  preloadEbaImages,
} from '../services/ebaMascot'
import {
  completeLinePractice,
  getOpeningDailyState,
  isLineAccessibleToday,
  markDemoSeen,
  type UserProgress,
} from '../services/progressService'
import { classifyMoveSound, playChessSound, preloadSounds } from '../services/soundService'

interface LearnPageProps {
  progress: UserProgress
  initialOpeningId?: string
  onUpdateProgress: (next: UserProgress) => void
}

type LearnPhase = 'demo' | 'practice' | 'result'

function isPlayerPly(ply: number, playerColor: PlayerColor): boolean {
  return playerColor === 'white' ? ply % 2 === 0 : ply % 2 === 1
}

function buildPositionAtPly(line: OpeningLine, ply: number): {
  chess: Chess
  lastMove?: [Key, Key]
} {
  const chess = new Chess()
  let lastMove: [Key, Key] | undefined
  const limit = Math.max(0, Math.min(ply, line.moves.length))
  for (let i = 0; i < limit; i += 1) {
    const move = chess.move(line.moves[i].san)
    if (move) {
      lastMove = [move.from as Key, move.to as Key]
    }
  }
  return { chess, lastMove }
}

function getExpectedMoveDetails(line: OpeningLine, ply: number): {
  from: Key
  to: Key
  san: string
} | null {
  if (ply < 0 || ply >= line.moves.length) {
    return null
  }
  const { chess } = buildPositionAtPly(line, ply)
  const move = chess.move(line.moves[ply].san)
  if (!move) {
    return null
  }
  return { from: move.from as Key, to: move.to as Key, san: move.san }
}

function formatLinePreview(line: OpeningLine): string {
  const tokens: string[] = []
  for (let i = 0; i < line.moves.length; i += 1) {
    if (i % 2 === 0) {
      tokens.push(`${Math.floor(i / 2) + 1}.${line.moves[i].san}`)
    } else {
      tokens.push(line.moves[i].san)
    }
  }
  return tokens.join(' ')
}

export function LearnPage({ progress, initialOpeningId, onUpdateProgress }: LearnPageProps) {
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(() =>
    getOpeningById(initialOpeningId ?? '') ? (initialOpeningId as string) : null,
  )

  const opening: OpeningDefinition =
    getOpeningById(selectedOpeningId ?? '') ?? OPENINGS[0]

  const dailyState = useMemo(() => getOpeningDailyState(progress, opening), [progress, opening])

  const [activeLineId, setActiveLineId] = useState<string>(() => dailyState.recommendedLineId)

  const activeLine: OpeningLine =
    opening.lines.find((l) => l.id === activeLineId) ?? opening.lines[0]

  const opProgress = progress.openings[opening.id]
  const hasSeenDemo = opProgress?.seenDemoLineIds.includes(activeLine.id) ?? false

  const [phase, setPhase] = useState<LearnPhase>(() => (hasSeenDemo ? 'practice' : 'demo'))
  const [demoStep, setDemoStep] = useState<number>(() =>
    activeLine.moves.length > 0 ? 1 : 0,
  )
  const [practicePly, setPracticePly] = useState<number>(0)
  const [practiceErrors, setPracticeErrors] = useState<number>(0)
  const [lastPracticeEvent, setLastPracticeEvent] = useState<'idle' | 'correct' | 'wrong' | 'hint'>('idle')
  const [speechSeed, setSpeechSeed] = useState<number>(0)
  const [practiceAttemptId, setPracticeAttemptId] = useState<number>(0)
  const [boardSyncNonce, setBoardSyncNonce] = useState<number>(0)
  const [practiceMessage, setPracticeMessage] = useState<string | null>(null)
  const [showHintArrow, setShowHintArrow] = useState<boolean>(false)
  const [resultSummary, setResultSummary] = useState<{
    passed: boolean
    errors: number
    unlockedNewLineId: string | null
  } | null>(null)

  const latestRef = useRef({
    progress,
    opening,
    activeLine,
    practiceErrors,
    onUpdateProgress,
  })

  useEffect(() => {
    preloadEbaImages()
  }, [])

  useEffect(() => {
    latestRef.current = {
      progress,
      opening,
      activeLine,
      practiceErrors,
      onUpdateProgress,
    }
  }, [progress, opening, activeLine, practiceErrors, onUpdateProgress])

  function resetSession(targetPhase: LearnPhase, line: OpeningLine = activeLine) {
    setPhase(targetPhase)
    setDemoStep(line.moves.length > 0 ? 1 : 0)
    setPracticePly(0)
    setPracticeErrors(0)
    setLastPracticeEvent('idle')
    setSpeechSeed(0)
    setPracticeAttemptId((n) => n + 1)
    setBoardSyncNonce((n) => n + 1)
    setPracticeMessage(null)
    setShowHintArrow(false)
    setResultSummary(null)
  }

  function handleSelectOpening(openingId: string) {
    setSelectedOpeningId(openingId)
    const nextOp = getOpeningById(openingId) ?? OPENINGS[0]
    const nextDaily = getOpeningDailyState(progress, nextOp)
    const targetLine =
      nextOp.lines.find((l) => l.id === nextDaily.recommendedLineId) ?? nextOp.lines[0]
    setActiveLineId(targetLine.id)
    const seen = progress.openings[nextOp.id]?.seenDemoLineIds.includes(targetLine.id) ?? false
    resetSession(seen ? 'practice' : 'demo', targetLine)
  }

  function handleSelectLine(line: OpeningLine) {
    setActiveLineId(line.id)
    const seen = opProgress?.seenDemoLineIds.includes(line.id) ?? false
    resetSession(seen ? 'practice' : 'demo', line)
  }

  function finishLine(finalErrors: number) {
    const snap = latestRef.current
    const outcome = completeLinePractice(
      snap.progress,
      snap.opening,
      snap.activeLine.id,
      finalErrors,
    )
    snap.onUpdateProgress(outcome.nextProgress)
    setResultSummary({
      passed: outcome.passed,
      errors: finalErrors,
      unlockedNewLineId: outcome.unlockedNewLineId,
    })
    setPhase('result')
  }

  // Opponent automatic reply during practice
  useEffect(() => {
    if (phase !== 'practice') {
      return
    }
    if (practicePly >= activeLine.moves.length) {
      return
    }
    if (isPlayerPly(practicePly, opening.playerColor)) {
      return
    }

    const timer = window.setTimeout(() => {
      const snap = latestRef.current
      const nextPly = practicePly + 1
      const { chess: beforeReply } = buildPositionAtPly(snap.activeLine, practicePly)
      const replySan = snap.activeLine.moves[practicePly]?.san
      if (replySan) {
        const replyMove = beforeReply.move(replySan)
        if (replyMove) {
          playChessSound(
            classifyMoveSound(replyMove, beforeReply.isCheckmate(), beforeReply.inCheck()),
            { isCapture: Boolean(replyMove.captured) },
          )
        }
      }
      setPracticePly(nextPly)
      if (nextPly >= snap.activeLine.moves.length) {
        const outcome = completeLinePractice(
          snap.progress,
          snap.opening,
          snap.activeLine.id,
          snap.practiceErrors,
        )
        snap.onUpdateProgress(outcome.nextProgress)
        setResultSummary({
          passed: outcome.passed,
          errors: snap.practiceErrors,
          unlockedNewLineId: outcome.unlockedNewLineId,
        })
        setPhase('result')
      }
    }, LEARN_REPLY_DELAY_MS)

    return () => {
      window.clearTimeout(timer)
    }
  }, [phase, practicePly, practiceAttemptId, activeLine.id, activeLine.moves.length, opening.playerColor])

  function handleStartPracticeFromDemo() {
    preloadSounds()
    onUpdateProgress(markDemoSeen(progress, opening.id, activeLine.id))
    resetSession('practice', activeLine)
  }

  function handleRequestHint() {
    if (!showHintArrow) {
      playChessSound('error')
      setShowHintArrow(true)
      setPracticeErrors((prev) => prev + 1)
      setLastPracticeEvent('hint')
      setSpeechSeed((n) => (practiceErrors === 0 ? 0 : n + 1))
    }
  }

  function handlePlayerMove(from: Key, to: Key) {
    if (phase !== 'practice') {
      return
    }
    if (practicePly >= activeLine.moves.length || !isPlayerPly(practicePly, opening.playerColor)) {
      return
    }

    const { chess: beforeChess } = buildPositionAtPly(activeLine, practicePly)
    const expected = getExpectedMoveDetails(activeLine, practicePly)
    if (!expected) {
      return
    }

    let playedMove: ReturnType<Chess['move']> | null = null
    try {
      playedMove = beforeChess.move({ from, to, promotion: 'q' })
    } catch {
      playedMove = null
    }

    if (playedMove?.san === expected.san) {
      playChessSound(
        classifyMoveSound(playedMove, beforeChess.isCheckmate(), beforeChess.inCheck()),
        { isCapture: Boolean(playedMove.captured) },
      )
      setPracticeMessage(null)
      setShowHintArrow(false)
      setLastPracticeEvent('correct')
      setSpeechSeed((n) => n + 1)
      const nextPly = practicePly + 1
      setPracticePly(nextPly)
      if (nextPly >= activeLine.moves.length) {
        finishLine(practiceErrors)
      }
    } else {
      playChessSound('error')
      setPracticeErrors((prev) => prev + 1)
      setLastPracticeEvent('wrong')
      setSpeechSeed((n) => (practiceErrors === 0 ? 0 : n + 1))
      setShowHintArrow(true)
      setPracticeMessage('Lance incorreto — siga a seta no tabuleiro.')
      setBoardSyncNonce((n) => n + 1)
    }
  }

  const currentPly =
    phase === 'demo'
      ? demoStep
      : phase === 'practice'
        ? practicePly
        : activeLine.moves.length

  const boardPosition = useMemo(
    () => buildPositionAtPly(activeLine, currentPly),
    [activeLine, currentPly],
  )

  const legalDests = useMemo(
    () => (phase === 'practice' ? getLegalDests(boardPosition.chess) : new Map<Key, Key[]>()),
    [phase, boardPosition],
  )

  const drawableShapes: DrawShape[] = useMemo(() => {
    if (phase === 'demo' && demoStep < activeLine.moves.length) {
      const nextExpected = getExpectedMoveDetails(activeLine, demoStep)
      if (nextExpected) {
        return [{ orig: nextExpected.from, dest: nextExpected.to, brush: 'demo' }]
      }
    }
    if (phase === 'practice' && showHintArrow) {
      const expected = getExpectedMoveDetails(activeLine, practicePly)
      if (expected) {
        return [{ orig: expected.from, dest: expected.to, brush: 'hint' }]
      }
    }
    return []
  }, [phase, demoStep, activeLine, showHintArrow, practicePly])

  const playerTurnNow =
    phase === 'practice' &&
    practicePly < activeLine.moves.length &&
    isPlayerPly(practicePly, opening.playerColor)

  const turnColor: PlayerColor =
    boardPosition.chess.turn() === 'w' ? 'white' : 'black'

  const currentDemoMove = demoStep > 0 ? activeLine.moves[demoStep - 1] : null
  const currentDemoMoveNumber = demoStep > 0 ? Math.floor((demoStep - 1) / 2) + 1 : 0
  const currentDemoMoveIsWhite = demoStep > 0 ? (demoStep - 1) % 2 === 0 : true

  const nextRecommendedLine = useMemo(() => {
    const updatedDaily = getOpeningDailyState(progress, opening)
    return opening.lines.find((l) => l.id === updatedDaily.recommendedLineId) ?? null
  }, [progress, opening])

  const demoMoveTag = currentDemoMove
    ? `${currentDemoMoveNumber}${currentDemoMoveIsWhite ? '.' : '...'} ${currentDemoMove.san}`
    : 'Início'

  const ebaDemoMessage = currentDemoMove
    ? getEbaMoveExplanation({
        san: currentDemoMove.san,
        comment: currentDemoMove.comment,
        plyIndex: demoStep - 1,
        lineId: activeLine.id,
        variationOffset: speechSeed,
      })
    : getEbaDemoIntro(activeLine.name)

  const ebaPractice = getEbaPracticeMessage({
    errors: practiceErrors,
    lastEvent: lastPracticeEvent,
    playerTurn: playerTurnNow,
    seed: speechSeed,
  })

  const ebaResult = resultSummary
    ? getEbaResultMessage({
        passed: resultSummary.passed,
        errors: resultSummary.errors,
        unlockedNewLine: Boolean(resultSummary.unlockedNewLineId),
      })
    : null

  if (selectedOpeningId === null) {
    return (
      <section className="learn-picker" aria-label="Escolher abertura">
        <div className="learn-picker-head">
          <h1 className="section-heading">Escolha uma abertura para aprender</h1>
          <EbaTutorCard
            mood="goofy"
            compact
            message="qual abertura vc quer treinar hoje amigao?? escolhe uma aki embaixo p eu te insina au au!!"
          />
        </div>

        <div className="learn-picker-grid">
          {OPENINGS.map((op) => {
            const prog = progress.openings[op.id]
            const masteredCount = prog?.masteredLineIds.length ?? 0
            const unlockedCount = prog?.unlockedCount ?? 1
            const opDaily = getOpeningDailyState(progress, op)
            const colorLabel = op.playerColor === 'white' ? 'Brancas' : 'Pretas'
            const statusText = opDaily.allUnlockedReviewedToday
              ? 'Revisão de hoje concluída'
              : `${opDaily.pendingReviewIds.length} ${opDaily.pendingReviewIds.length === 1 ? 'linha para revisar' : 'linhas para revisar'}`

            return (
              <button
                key={op.id}
                type="button"
                className="learn-picker-card"
                onClick={() => handleSelectOpening(op.id)}
              >
                <div className="learn-picker-card-top">
                  <span className="player-name">
                    <span className={`color-swatch ${op.playerColor}`} aria-hidden="true" />
                    {op.name}
                  </span>
                  <span className="opening-badge tabular">{colorLabel}</span>
                </div>
                <p className="muted-text">{op.description}</p>
                <div className="learn-picker-card-foot">
                  <span className="muted-text">{statusText}</span>
                  <span className="opening-badge tabular">
                    {masteredCount}/{op.lines.length} dominadas ({unlockedCount} liberadas)
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </section>
    )
  }

  return (
    <section className="workspace-grid workspace-learn" aria-label="Modo Aprender">
      <div className="board-column">
        <ChessBoard
          fen={boardPosition.chess.fen()}
          orientation={opening.playerColor}
          turnColor={turnColor}
          dests={legalDests}
          movableColor={playerTurnNow ? opening.playerColor : undefined}
          lastMove={boardPosition.lastMove}
          check={boardPosition.chess.inCheck() ? turnColor : false}
          drawableShapes={drawableShapes}
          viewOnly={phase !== 'practice'}
          syncNonce={boardSyncNonce}
          onMove={handlePlayerMove}
        />

        <div className="player-bar">
          <span className="player-name">
            <span className={`color-swatch ${opening.playerColor}`} aria-hidden="true" />
            {opening.name} — você joga de{' '}
            {opening.playerColor === 'white' ? 'Brancas' : 'Pretas'}
          </span>
          <span className="player-status tabular">
            {phase === 'demo'
              ? `Teoria ${demoStep}/${activeLine.moves.length}`
              : phase === 'practice'
                ? `Prática • ${practiceErrors} ${practiceErrors === 1 ? 'erro' : 'erros'}`
                : 'Concluída'}
          </span>
        </div>
      </div>

      <div className="panel-column">
        <div className="panel panel-tutor">
          <div className="learn-lesson-header">
            <h1 className="section-heading" style={{ fontSize: '1.18rem' }}>
              {opening.name}
            </h1>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSelectedOpeningId(null)}
            >
              <ChevronLeftIcon size={15} />
              Aberturas
            </button>
          </div>

          <h2 className="panel-heading">{activeLine.name}</h2>

          {phase === 'demo' && (
            <>
              <EbaTutorCard
                mood="goofy"
                moveTag={demoMoveTag}
                message={ebaDemoMessage}
                actionLabel={currentDemoMove ? 'Outra fala' : undefined}
                onAction={currentDemoMove ? () => setSpeechSeed((n) => n + 1) : undefined}
              />

              <div className="btn-row">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={demoStep <= 0}
                  onClick={() => setDemoStep((s) => Math.max(0, s - 1))}
                >
                  <ChevronLeftIcon size={16} />
                  Anterior
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={demoStep >= activeLine.moves.length}
                  onClick={() => {
                    const nextStep = Math.min(activeLine.moves.length, demoStep + 1)
                    if (nextStep > demoStep) {
                      const { chess: demoChess } = buildPositionAtPly(activeLine, demoStep)
                      const san = activeLine.moves[demoStep]?.san
                      if (san) {
                        const m = demoChess.move(san)
                        if (m) {
                          playChessSound(
                            classifyMoveSound(m, demoChess.isCheckmate(), demoChess.inCheck()),
                            { isCapture: Boolean(m.captured) },
                          )
                        }
                      }
                    }
                    setDemoStep(nextStep)
                  }}
                >
                  Próximo
                  <ChevronRightIcon size={16} />
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleStartPracticeFromDemo}
                >
                  <PlayIcon size={15} />
                  Praticar esta linha
                </button>
              </div>
            </>
          )}

          {phase === 'practice' && (
            <>
              <EbaTutorCard mood={ebaPractice.mood} message={ebaPractice.text} />

              <p className="muted-text">
                {playerTurnNow
                  ? 'Faça o seu próximo lance no tabuleiro.'
                  : 'Aguardando resposta…'}
              </p>

              {practiceMessage && (
                <div className="notice notice-error" role="status">
                  <AlertCircleIcon className="notice-icon" />
                  <span>{practiceMessage}</span>
                </div>
              )}

              {!practiceMessage && showHintArrow && (
                <div className="notice notice-hint" role="status">
                  <LightbulbIcon className="notice-icon" />
                  <span>Dica exibida no tabuleiro (+1 erro).</span>
                </div>
              )}

              <div className="btn-row">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!playerTurnNow || showHintArrow}
                  onClick={handleRequestHint}
                >
                  <LightbulbIcon size={16} />
                  Ver dica
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => resetSession('demo')}
                >
                  <BookOpenIcon size={16} />
                  Rever teoria
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    playChessSound('restart')
                    resetSession('practice')
                  }}
                >
                  <RefreshCwIcon size={16} />
                  Recomeçar
                </button>
              </div>
            </>
          )}

          {phase === 'result' && resultSummary && (
            <>
              {ebaResult && (
                <EbaTutorCard mood={ebaResult.mood} message={ebaResult.text} />
              )}

              {resultSummary.passed ? (
                <div className="notice notice-success" role="status">
                  <CheckIcon className="notice-icon" />
                  <div>
                    <strong>Linha concluída sem erros!</strong>
                    <div>
                      {resultSummary.unlockedNewLineId
                        ? 'Nova variação liberada para você praticar.'
                        : dailyState.allLinesMastered && dailyState.allUnlockedReviewedToday
                          ? 'Todas as linhas desta abertura foram revisadas hoje.'
                          : 'Revisão registrada para hoje.'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="notice notice-error" role="status">
                  <AlertCircleIcon className="notice-icon" />
                  <div>
                    <strong>
                      Você teve {resultSummary.errors}{' '}
                      {resultSummary.errors === 1 ? 'erro' : 'erros'}.
                    </strong>
                    <div>Repita a linha e conclua com 0 erros para avançar.</div>
                  </div>
                </div>
              )}

              <div className="btn-row">
                {!resultSummary.passed && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => resetSession('practice')}
                  >
                    <RefreshCwIcon size={16} />
                    Repetir linha
                  </button>
                )}

                {resultSummary.passed &&
                  nextRecommendedLine &&
                  nextRecommendedLine.id !== activeLine.id && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleSelectLine(nextRecommendedLine)}
                    >
                      <ChevronRightIcon size={16} />
                      Ir para {nextRecommendedLine.name}
                    </button>
                  )}

                <button
                  type="button"
                  className="btn"
                  onClick={() => resetSession('practice')}
                >
                  Praticar de novo
                </button>
              </div>
            </>
          )}
        </div>

        <div className="panel panel-lines">
          <div className="learn-lines-header">
            <h2 className="panel-heading">
              Variantes ({opProgress?.unlockedCount ?? 1}/{opening.lines.length})
            </h2>
            <span className="muted-text">{opening.description}</span>
          </div>

          <div className="line-list line-list--compact" role="list" aria-label="Linhas da abertura">
            {opening.lines.map((line, index) => {
              const unlocked = index < (opProgress?.unlockedCount ?? 1)
              const accessibleToday = isLineAccessibleToday(progress, opening, line.id)
              const reviewedToday = dailyState.reviewedTodayIds.includes(line.id)
              const mastered = opProgress?.masteredLineIds.includes(line.id) ?? false
              const isCurrent = line.id === activeLine.id

              let statusLabel = 'Pendente hoje'
              if (!unlocked) {
                statusLabel = 'Bloqueada'
              } else if (!accessibleToday) {
                statusLabel = 'Revise anteriores'
              } else if (reviewedToday) {
                statusLabel = 'Revisada hoje'
              } else if (mastered) {
                statusLabel = 'Revisar hoje'
              }

              return (
                <div key={line.id} role="listitem">
                  <button
                    type="button"
                    className="line-item"
                    aria-current={isCurrent ? 'true' : undefined}
                    disabled={!accessibleToday}
                    onClick={() => handleSelectLine(line)}
                  >
                    <div className="line-item-main">
                      <span className="line-item-title">
                        {index + 1}. {line.name}
                      </span>
                      <span className="line-item-moves mono">{formatLinePreview(line)}</span>
                    </div>
                    <span className="line-item-status">
                      {!accessibleToday ? (
                        <LockIcon size={14} />
                      ) : reviewedToday ? (
                        <CheckIcon size={14} />
                      ) : null}
                      <span>{statusLabel}</span>
                    </span>
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
