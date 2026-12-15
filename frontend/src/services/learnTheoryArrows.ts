import { Chess, type Square } from 'chess.js'
import type { DrawShape } from 'chessground/draw'
import type { Key } from 'chessground/types'
import type { OpeningLine } from '../data/openings/types'

const CENTRAL_SQUARES = new Set<string>(['c4', 'c5', 'd4', 'd5', 'e4', 'e5', 'f4', 'f5'])

const KNIGHT_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
]

const BISHOP_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
]

const ROOK_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]

function coordsToSquare(fileIdx: number, rankIdx: number): Square | null {
  if (fileIdx < 0 || fileIdx > 7 || rankIdx < 0 || rankIdx > 7) {
    return null
  }
  return `${String.fromCharCode(97 + fileIdx)}${rankIdx + 1}` as Square
}

function squareToCoords(square: string): [number, number] {
  return [square.charCodeAt(0) - 97, Number.parseInt(square[1], 10) - 1]
}

function collectPieceControlSquares(
  chess: Chess,
  square: Square,
  pieceType: string,
  color: 'w' | 'b',
): Square[] {
  const [f, r] = squareToCoords(square)
  const results: Square[] = []

  if (pieceType === 'p') {
    const dir = color === 'w' ? 1 : -1
    for (const df of [-1, 1]) {
      const target = coordsToSquare(f + df, r + dir)
      if (target) {
        results.push(target)
      }
    }
    return results
  }

  if (pieceType === 'n') {
    for (const [df, dr] of KNIGHT_DELTAS) {
      const target = coordsToSquare(f + df, r + dr)
      if (target) {
        results.push(target)
      }
    }
    return results
  }

  const dirs: Array<readonly [number, number]> = []
  if (pieceType === 'b' || pieceType === 'q') {
    dirs.push(...BISHOP_DIRS)
  }
  if (pieceType === 'r' || pieceType === 'q') {
    dirs.push(...ROOK_DIRS)
  }
  if (pieceType === 'k') {
    for (const df of [-1, 0, 1]) {
      for (const dr of [-1, 0, 1]) {
        if (df === 0 && dr === 0) {
          continue
        }
        const target = coordsToSquare(f + df, r + dr)
        if (target) {
          results.push(target)
        }
      }
    }
    return results
  }

  for (const [df, dr] of dirs) {
    let cf = f + df
    let cr = r + dr
    while (cf >= 0 && cf <= 7 && cr >= 0 && cr <= 7) {
      const sq = coordsToSquare(cf, cr)
      if (!sq) {
        break
      }
      results.push(sq)
      if (chess.get(sq)) {
        break
      }
      cf += df
      cr += dr
    }
  }

  return results
}

export function getDemoSupportShapes(line: OpeningLine, demoStep: number): DrawShape[] {
  const chess = new Chess()
  let lastPlayedMove: ReturnType<Chess['move']> | null = null
  const clampedStep = Math.max(0, Math.min(demoStep, line.moves.length))

  for (let i = 0; i < clampedStep; i += 1) {
    lastPlayedMove = chess.move(line.moves[i].san)
  }

  let nextOrig: Key | null = null
  let nextDest: Key | null = null
  if (clampedStep < line.moves.length) {
    const peekChess = new Chess(chess.fen())
    const nextMove = peekChess.move(line.moves[clampedStep].san)
    if (nextMove) {
      nextOrig = nextMove.from as Key
      nextDest = nextMove.to as Key
    }
  }

  const shapes: DrawShape[] = []
  const seenEdges = new Set<string>()

  const pushArrow = (orig: Key, dest: Key, brush: string) => {
    const key = `${orig}->${dest}`
    if (orig === dest || seenEdges.has(key)) {
      return
    }
    seenEdges.add(key)
    shapes.push({ orig, dest, brush })
  }

  // Always show the next move preview arrow first when available
  if (nextOrig && nextDest) {
    pushArrow(nextOrig, nextDest, 'demo')
  }

  if (lastPlayedMove) {
    const movedColor = lastPlayedMove.color
    const weakEnemySquare = movedColor === 'w' ? 'f7' : 'f2'

    // Castling activates the rook toward the center/e-file
    if (lastPlayedMove.san.startsWith('O-O')) {
      const rookTarget = movedColor === 'w' ? ('e1' as Key) : ('e8' as Key)
      const rookFrom =
        lastPlayedMove.san === 'O-O'
          ? ((movedColor === 'w' ? 'f1' : 'f8') as Key)
          : ((movedColor === 'w' ? 'd1' : 'd8') as Key)
      pushArrow(rookFrom, rookTarget, 'blue')
      return shapes
    }

    const fromSq = lastPlayedMove.to as Square
    const reached = collectPieceControlSquares(chess, fromSq, lastPlayedMove.piece, movedColor)

    const attackTargets: Square[] = []
    const controlTargets: Square[] = []

    for (const sq of reached) {
      const occupant = chess.get(sq)
      if (occupant && occupant.color !== movedColor) {
        attackTargets.push(sq)
      } else if (sq === weakEnemySquare && !occupant) {
        attackTargets.push(sq)
      } else if (occupant && occupant.color === movedColor) {
        controlTargets.push(sq)
      } else if (CENTRAL_SQUARES.has(sq)) {
        controlTargets.push(sq)
      }
    }

    // Also highlight forward pawn-break / central squares for quiet pawn advances (e.g. c3->d4, c6->d5)
    if (lastPlayedMove.piece === 'p') {
      for (const sq of reached) {
        if (!controlTargets.includes(sq) && !attackTargets.includes(sq)) {
          controlTargets.push(sq)
        }
      }
    }

    let supportCount = 0
    for (const sq of attackTargets) {
      if (supportCount >= 2) {
        break
      }
      pushArrow(fromSq as Key, sq as Key, 'red')
      supportCount += 1
    }

    // Prefer central squares before random friendly piece protections unless few arrows
    const orderedControls = [
      ...controlTargets.filter((sq) => CENTRAL_SQUARES.has(sq)),
      ...controlTargets.filter((sq) => !CENTRAL_SQUARES.has(sq)),
    ]

    for (const sq of orderedControls) {
      if (supportCount >= 3) {
        break
      }
      pushArrow(fromSq as Key, sq as Key, 'blue')
      supportCount += 1
    }
  }

  return shapes
}
