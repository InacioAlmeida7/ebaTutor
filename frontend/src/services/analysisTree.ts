import { Chess, type Move, type Square } from 'chess.js'
import type { Key } from 'chessground/types'
import { findBookMove } from '../data/openingBook'
import type { PlayerColor } from '../data/openings/types'
import { createGameFromOpening, type PromotionPiece } from './chessHelpers'

export const DEFAULT_START_FEN = new Chess().fen()

export interface AnalysisNode {
  id: string
  parentId: string | null
  ply: number
  san: string | null
  uci: string | null
  from: Key | null
  to: Key | null
  fen: string
  mover: PlayerColor | null
  childrenIds: string[]
}

export interface AnalysisTree {
  rootId: string
  nodes: Record<string, AnalysisNode>
  currentId: string
  initialFen: string
}

function allocateNodeId(nodes: Record<string, AnalysisNode>): string {
  let idx = Object.keys(nodes).length
  let candidate = `n_${idx}`
  while (candidate in nodes) {
    idx += 1
    candidate = `n_${idx}`
  }
  return candidate
}

function parseMoveInput(
  move: { from: Key; to: Key; promotion?: PromotionPiece } | string,
): { from: Square; to: Square; promotion?: PromotionPiece } | string {
  if (typeof move !== 'string') {
    return {
      from: move.from as Square,
      to: move.to as Square,
      promotion: move.promotion,
    }
  }
  const trimmed = move.trim()
  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(trimmed)) {
    return {
      from: trimmed.slice(0, 2) as Square,
      to: trimmed.slice(2, 4) as Square,
      promotion: trimmed.length === 5 ? (trimmed[4] as PromotionPiece) : undefined,
    }
  }
  return trimmed
}

function fenMoveMeta(fen: string): { turn: 'w' | 'b'; moveNumber: number } {
  const parts = fen.split(' ')
  const turn = parts[1] === 'b' ? 'b' : 'w'
  const parsed = Number.parseInt(parts[5] ?? '1', 10)
  return {
    turn,
    moveNumber: Number.isFinite(parsed) && parsed >= 1 ? parsed : 1,
  }
}

export function createAnalysisTree(initialFen?: string): AnalysisTree {
  const chess = initialFen ? new Chess(initialFen) : new Chess()
  const canonicalFen = chess.fen()
  const rootId = 'root'
  return {
    rootId,
    initialFen: canonicalFen,
    currentId: rootId,
    nodes: {
      [rootId]: {
        id: rootId,
        parentId: null,
        ply: 0,
        san: null,
        uci: null,
        from: null,
        to: null,
        fen: canonicalFen,
        mover: null,
        childrenIds: [],
      },
    },
  }
}

export function playMoveOnTree(
  tree: AnalysisTree,
  move: { from: Key; to: Key; promotion?: PromotionPiece } | string,
): { tree: AnalysisTree; node: AnalysisNode; isNew: boolean; verbose: Move } | null {
  const parent = tree.nodes[tree.currentId]
  if (!parent) {
    return null
  }

  const chess = new Chess(parent.fen)
  let verbose: Move
  try {
    const result = chess.move(parseMoveInput(move))
    if (!result) {
      return null
    }
    verbose = result
  } catch {
    return null
  }

  const uci = `${verbose.from}${verbose.to}${verbose.promotion ?? ''}`.toLowerCase()
  for (const childId of parent.childrenIds) {
    const existing = tree.nodes[childId]
    if (existing && existing.uci === uci) {
      return {
        tree: { ...tree, currentId: existing.id },
        node: existing,
        isNew: false,
        verbose,
      }
    }
  }

  const nodeId = allocateNodeId(tree.nodes)
  const newNode: AnalysisNode = {
    id: nodeId,
    parentId: parent.id,
    ply: parent.ply + 1,
    san: verbose.san,
    uci,
    from: verbose.from as Key,
    to: verbose.to as Key,
    fen: chess.fen(),
    mover: verbose.color === 'w' ? 'white' : 'black',
    childrenIds: [],
  }

  const updatedParent: AnalysisNode = {
    ...parent,
    childrenIds: [...parent.childrenIds, nodeId],
  }

  return {
    tree: {
      ...tree,
      currentId: nodeId,
      nodes: {
        ...tree.nodes,
        [parent.id]: updatedParent,
        [nodeId]: newNode,
      },
    },
    node: newNode,
    isNew: true,
    verbose,
  }
}

export function createAnalysisTreeFromOpening(openingId: string): AnalysisTree {
  let tree = createAnalysisTree()
  if (!openingId || openingId === 'standard') {
    return tree
  }
  const { chess } = createGameFromOpening(openingId)
  for (const m of chess.history({ verbose: true })) {
    const applied = playMoveOnTree(tree, {
      from: m.from as Key,
      to: m.to as Key,
      promotion: m.promotion as PromotionPiece | undefined,
    })
    if (applied) {
      tree = applied.tree
    }
  }
  return tree
}

export function createAnalysisTreeFromPgnOrFen(
  input: string,
): { tree: AnalysisTree; error: null } | { tree: null; error: string } {
  const trimmed = input.trim()
  if (!trimmed) {
    return { tree: null, error: 'Cole um FEN ou PGN válido.' }
  }

  // Try raw FEN first when the text has no newlines
  if (!trimmed.includes('\n')) {
    try {
      const fenChess = new Chess(trimmed)
      return { tree: createAnalysisTree(fenChess.fen()), error: null }
    } catch {
      // Not a raw FEN; continue to PGN parser
    }
  }

  const pgnChess = new Chess()
  try {
    pgnChess.loadPgn(trimmed, { strict: false })
  } catch {
    return { tree: null, error: 'Não foi possível interpretar este FEN ou PGN.' }
  }

  const headers = pgnChess.getHeaders()
  const headerFen = headers.FEN?.trim()
  const history = pgnChess.history({ verbose: true })
  if (history.length === 0 && !headerFen) {
    return { tree: null, error: 'Nenhum lance válido ou FEN encontrado no texto.' }
  }

  let tree: AnalysisTree
  try {
    tree = createAnalysisTree(headerFen || undefined)
  } catch {
    return { tree: null, error: 'Cabeçalho FEN inválido no PGN.' }
  }

  for (const m of history) {
    const res = playMoveOnTree(tree, {
      from: m.from as Key,
      to: m.to as Key,
      promotion: m.promotion as PromotionPiece | undefined,
    })
    if (res) {
      tree = res.tree
    }
  }
  return { tree, error: null }
}

export function goBack(tree: AnalysisTree): AnalysisTree {
  const current = tree.nodes[tree.currentId]
  if (!current || !current.parentId) {
    return tree
  }
  return { ...tree, currentId: current.parentId }
}

export function goForward(tree: AnalysisTree): AnalysisTree {
  const current = tree.nodes[tree.currentId]
  if (!current || current.childrenIds.length === 0) {
    return tree
  }
  return { ...tree, currentId: current.childrenIds[0] }
}

export function goStart(tree: AnalysisTree): AnalysisTree {
  if (tree.currentId === tree.rootId) {
    return tree
  }
  return { ...tree, currentId: tree.rootId }
}

export function goEnd(tree: AnalysisTree): AnalysisTree {
  let cursor = tree.nodes[tree.currentId]
  if (!cursor) {
    return tree
  }
  while (cursor.childrenIds.length > 0) {
    const next = tree.nodes[cursor.childrenIds[0]]
    if (!next) {
      break
    }
    cursor = next
  }
  if (cursor.id === tree.currentId) {
    return tree
  }
  return { ...tree, currentId: cursor.id }
}

export function selectNode(tree: AnalysisTree, nodeId: string): AnalysisTree {
  if (!tree.nodes[nodeId] || tree.currentId === nodeId) {
    return tree
  }
  return { ...tree, currentId: nodeId }
}

export function findVariationAnchorId(tree: AnalysisTree, nodeId: string): string | null {
  let cursor: AnalysisNode | undefined = tree.nodes[nodeId]
  while (cursor && cursor.parentId) {
    const parent: AnalysisNode | undefined = tree.nodes[cursor.parentId]
    if (!parent) {
      return null
    }
    if (parent.childrenIds.indexOf(cursor.id) > 0) {
      return cursor.id
    }
    cursor = parent
  }
  return null
}

export function promoteVariation(tree: AnalysisTree, nodeId: string): AnalysisTree {
  const anchorId = findVariationAnchorId(tree, nodeId)
  if (!anchorId) {
    return tree
  }
  const anchor = tree.nodes[anchorId]
  if (!anchor || !anchor.parentId) {
    return tree
  }
  const parent = tree.nodes[anchor.parentId]
  if (!parent) {
    return tree
  }
  const idx = parent.childrenIds.indexOf(anchorId)
  if (idx <= 0) {
    return tree
  }
  const reordered = [anchorId, ...parent.childrenIds.filter((id) => id !== anchorId)]
  return {
    ...tree,
    nodes: {
      ...tree.nodes,
      [parent.id]: {
        ...parent,
        childrenIds: reordered,
      },
    },
  }
}

export function deleteFromNode(tree: AnalysisTree, nodeId: string): AnalysisTree {
  if (nodeId === tree.rootId) {
    return tree
  }
  const target = tree.nodes[nodeId]
  if (!target || !target.parentId) {
    return tree
  }
  const parent = tree.nodes[target.parentId]
  if (!parent) {
    return tree
  }

  const toDelete = new Set<string>()
  const stack = [nodeId]
  while (stack.length > 0) {
    const id = stack.pop()!
    if (toDelete.has(id)) {
      continue
    }
    toDelete.add(id)
    const node = tree.nodes[id]
    if (node) {
      for (const childId of node.childrenIds) {
        stack.push(childId)
      }
    }
  }

  const nextNodes: Record<string, AnalysisNode> = {}
  for (const [id, node] of Object.entries(tree.nodes)) {
    if (!toDelete.has(id)) {
      nextNodes[id] = node
    }
  }
  nextNodes[parent.id] = {
    ...parent,
    childrenIds: parent.childrenIds.filter((id) => id !== nodeId),
  }

  return {
    ...tree,
    nodes: nextNodes,
    currentId: toDelete.has(tree.currentId) ? parent.id : tree.currentId,
  }
}

export function getPathToNode(tree: AnalysisTree, nodeId: string = tree.currentId): AnalysisNode[] {
  const path: AnalysisNode[] = []
  let cursor: AnalysisNode | undefined = tree.nodes[nodeId]
  while (cursor) {
    path.push(cursor)
    cursor = cursor.parentId ? tree.nodes[cursor.parentId] : undefined
  }
  path.reverse()
  return path
}

export function formatPvToSan(fen: string, pvUci: string[], maxPlies: number = 8): string {
  if (!pvUci || pvUci.length === 0) {
    return ''
  }
  const chess = new Chess(fen)
  const parts: string[] = []
  const limit = Math.min(maxPlies, pvUci.length)

  for (let i = 0; i < limit; i += 1) {
    const uci = pvUci[i].trim()
    if (uci.length < 4 || uci.length > 5) {
      break
    }
    const isWhite = chess.turn() === 'w'
    const moveNumber = chess.moveNumber()
    let played: Move | null = null
    try {
      played = chess.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: uci.length === 5 ? (uci[4] as PromotionPiece) : undefined,
      })
    } catch {
      break
    }
    if (!played) {
      break
    }
    if (isWhite) {
      parts.push(`${moveNumber}. ${played.san}`)
    } else if (i === 0) {
      parts.push(`${moveNumber}... ${played.san}`)
    } else {
      parts.push(played.san)
    }
  }

  return parts.join(' ')
}

export function detectOpeningForPath(path: AnalysisNode[]): string | null {
  for (let i = path.length - 1; i >= 1; i -= 1) {
    const node = path[i]
    const parent = path[i - 1]
    if (!node.uci) {
      continue
    }
    const hit = findBookMove(parent.fen, node.uci)
    if (hit) {
      return hit.openingName
    }
  }
  return null
}

function serializeBranch(
  tree: AnalysisTree,
  firstChildId: string,
  forceMoveNumber: boolean,
): string[] {
  const tokens: string[] = []
  let cursorId: string | null = firstChildId
  let needNumber = forceMoveNumber

  while (cursorId) {
    const node: AnalysisNode | undefined = tree.nodes[cursorId]
    if (!node || !node.parentId || !node.san) {
      break
    }
    const parent = tree.nodes[node.parentId]
    const meta = fenMoveMeta(parent.fen)

    if (meta.turn === 'w') {
      tokens.push(`${meta.moveNumber}. ${node.san}`)
    } else if (needNumber) {
      tokens.push(`${meta.moveNumber}... ${node.san}`)
    } else {
      tokens.push(node.san)
    }

    // Emit sibling variations right after the mainline move (PGN standard)
    const siblings = parent.childrenIds
    if (siblings.length > 1 && siblings[0] === node.id) {
      for (let i = 1; i < siblings.length; i += 1) {
        const subTokens = serializeBranch(tree, siblings[i], true)
        if (subTokens.length > 0) {
          tokens.push(`(${subTokens.join(' ')})`)
        }
      }
      needNumber = true
    } else {
      needNumber = false
    }

    cursorId = node.childrenIds[0] ?? null
  }

  return tokens
}

export function exportTreeToPgn(tree: AnalysisTree): string {
  const headers: string[] = [
    '[Event "ebaTutor Análise"]',
    '[Site "ebaTutor"]',
  ]
  if (tree.initialFen !== DEFAULT_START_FEN) {
    headers.push(`[FEN "${tree.initialFen}"]`)
    headers.push('[SetUp "1"]')
  }

  const root = tree.nodes[tree.rootId]
  const movetext =
    root && root.childrenIds.length > 0
      ? serializeBranch(tree, root.childrenIds[0], true).join(' ')
      : ''

  if (!movetext) {
    return `${headers.join('\n')}\n\n*`
  }
  return `${headers.join('\n')}\n\n${movetext} *`
}
