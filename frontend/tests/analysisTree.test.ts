import { describe, expect, it } from 'vitest'
import {
  createAnalysisTree,
  createAnalysisTreeFromOpening,
  createAnalysisTreeFromPgnOrFen,
  deleteFromNode,
  detectOpeningForPath,
  exportTreeToPgn,
  formatPvToSan,
  getPathToNode,
  goBack,
  goEnd,
  goForward,
  goStart,
  playMoveOnTree,
  promoteVariation,
  selectNode,
} from '../src/services/analysisTree'

describe('Analysis variation tree & PV formatting', () => {
  it('builds mainline, deduplicates repeated moves, and creates branching variations', () => {
    let tree = createAnalysisTree()
    const e4 = playMoveOnTree(tree, 'e4')
    expect(e4).not.toBeNull()
    expect(e4!.isNew).toBe(true)
    tree = e4!.tree

    const e5 = playMoveOnTree(tree, 'e5')!
    tree = e5.tree

    const nf3 = playMoveOnTree(tree, 'Nf3')!
    tree = nf3.tree

    // Rewind to 1... e5 and try duplicate Nf3 vs new variation g4
    tree = goBack(tree)
    expect(tree.currentId).toBe(e5.node.id)

    const duplicateNf3 = playMoveOnTree(tree, 'g1f3')!
    expect(duplicateNf3.isNew).toBe(false)
    expect(duplicateNf3.node.id).toBe(nf3.node.id)

    const g4 = playMoveOnTree(tree, 'g4')!
    expect(g4.isNew).toBe(true)
    tree = g4.tree

    const parent = tree.nodes[e5.node.id]
    expect(parent.childrenIds).toEqual([nf3.node.id, g4.node.id])

    // Navigation helpers follow mainline and jump cleanly
    tree = goStart(tree)
    expect(tree.currentId).toBe(tree.rootId)
    tree = goForward(tree)
    expect(tree.currentId).toBe(e4!.node.id)
    tree = goEnd(tree)
    expect(tree.currentId).toBe(nf3.node.id)

    const pgn = exportTreeToPgn(tree)
    expect(pgn).toContain('1. e4 e5 2. Nf3 (2. g4) *')
  })

  it('promotes variations and deletes subtrees cleanly', () => {
    let tree = createAnalysisTree()
    const e4 = playMoveOnTree(tree, 'e4')!
    tree = e4.tree
    const e5 = playMoveOnTree(tree, 'e5')!
    tree = e5.tree
    tree = goBack(tree)
    const c5 = playMoveOnTree(tree, 'c5')!
    tree = c5.tree
    const nf3 = playMoveOnTree(tree, 'Nf3')!
    tree = nf3.tree

    // Promote 1... c5 branch while viewing 2. Nf3 inside it
    tree = promoteVariation(tree, nf3.node.id)
    expect(tree.nodes[e4.node.id].childrenIds[0]).toBe(c5.node.id)
    expect(goEnd(goStart(tree)).currentId).toBe(nf3.node.id)

    // Delete subtree from 1... c5 while currently inside it -> steps back to parent 1. e4
    tree = deleteFromNode(tree, c5.node.id)
    expect(tree.currentId).toBe(e4.node.id)
    expect(tree.nodes[c5.node.id]).toBeUndefined()
    expect(tree.nodes[nf3.node.id]).toBeUndefined()
  })

  it('parses FEN and PGN inputs and rejects invalid text', () => {
    const customFen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2'
    const fenRes = createAnalysisTreeFromPgnOrFen(customFen)
    expect(fenRes.error).toBeNull()
    expect(fenRes.tree?.initialFen).toBe(customFen)
    expect(exportTreeToPgn(fenRes.tree!)).toContain(`[FEN "${customFen}"]`)

    const pgnRes = createAnalysisTreeFromPgnOrFen('1. d4 d5 2. c4 e6')
    expect(pgnRes.error).toBeNull()
    const path = getPathToNode(goEnd(pgnRes.tree!))
    expect(path.map((n) => n.san).filter(Boolean)).toEqual(['d4', 'd5', 'c4', 'e6'])

    const badRes = createAnalysisTreeFromPgnOrFen('invalid-move-xyz')
    expect(badRes.tree).toBeNull()
    expect(badRes.error).toBeTruthy()
  })

  it('formats UCI PV lines to numbered SAN and detects opening names along paths', () => {
    const startTree = createAnalysisTree()
    const whitePv = formatPvToSan(startTree.initialFen, ['e2e4', 'e7e5', 'g1f3', 'b8c6'])
    expect(whitePv).toBe('1. e4 e5 2. Nf3 Nc6')

    const italianTree = createAnalysisTreeFromOpening('italian')
    const italianPath = getPathToNode(italianTree)
    expect(detectOpeningForPath(italianPath)).toContain('Italiana')

    const blackTurnFen = italianPath[1].fen // After 1.e4
    const blackPv = formatPvToSan(blackTurnFen, ['e7e5', 'g1f3', 'b8c6'])
    expect(blackPv).toBe('1... e5 2. Nf3 Nc6')
  })

  it('selects existing nodes without mutating structure', () => {
    const tree = createAnalysisTreeFromOpening('scotch')
    const path = getPathToNode(tree)
    const afterBack = selectNode(tree, path[2].id)
    expect(afterBack.currentId).toBe(path[2].id)
  })
})
