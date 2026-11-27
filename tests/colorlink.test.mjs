import test from 'node:test'
import assert from 'node:assert/strict'
import { PUZZLES, SIZES, nextPuzzle, solutionFor } from '../src/games/colorlink/puzzles.ts'
import { areAdjacent, extendPath, isConnected, isSolved, startPath } from '../src/games/colorlink/rules.ts'

const puzzle = {
  id: 1, size: 3,
  pairs: [
    { id: 1, color: 'red', endpoint: [0, 2] },
    { id: 2, color: 'blue', endpoint: [3, 5] },
    { id: 3, color: 'green', endpoint: [6, 8] },
  ],
}

test('resuming a tip preserves its route and lets it extend without changing the saved snapshot', () => {
  const before = { 1: [0, 1, 4] }
  const resumed = startPath(puzzle, before, 4)
  assert.equal(resumed.pairId, 1)
  assert.equal(resumed.paths, before)
  assert.deepEqual(extendPath(puzzle, resumed.paths, resumed.pairId, 7)[1], [0, 1, 4, 7])
  assert.deepEqual(before, { 1: [0, 1, 4] })
})

test('resuming in the middle trims only that wire; dots restart and empty cells reject', () => {
  const before = { 1: [0, 1, 4, 7], 2: [3] }
  const resumed = startPath(puzzle, before, 1)
  assert.deepEqual(resumed.paths, { 1: [0, 1], 2: [3] })
  assert.equal(resumed.paths[2], before[2])
  assert.deepEqual(extendPath(puzzle, resumed.paths, 1, 2)[1], [0, 1, 2])
  assert.deepEqual(before[1], [0, 1, 4, 7])
  assert.deepEqual(startPath(puzzle, before, 0).paths[1], [0])
  assert.deepEqual(startPath(puzzle, before, 2).paths[1], [2])
  assert.equal(startPath(puzzle, before, 8).pairId, 3)
  assert.equal(startPath(puzzle, before, 5).pairId, 2)
  assert.equal(startPath(puzzle, before, -1), null)
  assert.equal(startPath(puzzle, { 1: [0] }, 4), null)
})

test('adjacency rejects diagonals and wrapping between rows', () => {
  assert.equal(areAdjacent(0, 1, 3), true)
  assert.equal(areAdjacent(0, 3, 3), true)
  assert.equal(areAdjacent(2, 3, 3), false)
  assert.equal(areAdjacent(0, 4, 3), false)
})

test('drawing extends immutably, completes in either direction, and backtracks', () => {
  const initial = { 1: [0] }
  const middle = extendPath(puzzle, initial, 1, 1)
  assert.deepEqual(initial, { 1: [0] })
  const complete = extendPath(puzzle, middle, 1, 2)
  assert.equal(isConnected(puzzle.pairs[0], complete[1]), true)
  assert.equal(isConnected(puzzle.pairs[0], [2, 1, 0]), true)
  assert.deepEqual(extendPath(puzzle, complete, 1, 0), { 1: [0] })
  assert.deepEqual(extendPath(puzzle, complete, 1, 1)[1], [0, 1])
})

test('drawing blocks foreign dots, occupied squares, diagonals, and invalid cells', () => {
  const paths = { 1: [0], 2: [5, 4] }
  for (const cell of [-1, 9, 0.5, 4, 3]) assert.equal(extendPath(puzzle, paths, 1, cell), paths)
  const adjacentOccupied = { 1: [0, 1], 2: [5, 4] }
  assert.equal(extendPath(puzzle, adjacentOccupied, 1, 4), adjacentOccupied)
  const complete = { 1: [0, 1, 2] }
  assert.equal(extendPath(puzzle, complete, 1, 5), complete)
})

test('winning requires connected, continuous, nonoverlapping paths covering every square', () => {
  const solution = { 1: [0, 1, 2], 2: [3, 4, 5], 3: [6, 7, 8] }
  assert.equal(isSolved(puzzle, solution), true)
  assert.equal(isSolved(puzzle, { ...solution, 1: [0, 2] }), false)
  assert.equal(isSolved(puzzle, { ...solution, 1: [0, 1] }), false)
  assert.equal(isSolved(puzzle, { ...solution, 2: [3, 0, 1, 4, 5] }), false)
  assert.equal(isSolved({ id: 2, size: 3, pairs: [puzzle.pairs[0]] }, { 1: [0, 1, 2] }), false)
})

test('all starter puzzles can be solved through legal moves and fill their boards', () => {
  assert.equal(new Set(PUZZLES.map(item => item.id)).size, PUZZLES.length)
  for (const size of SIZES) {
    const boards = PUZZLES.filter(item => item.size === size)
    assert.equal(boards.length, size === 5 ? 10 : 2)
    const endpoints = new Set(boards.map(board => JSON.stringify(board.pairs.map(pair => pair.endpoint))))
    assert.equal(endpoints.size, boards.length, 'Each level has a distinct endpoint layout')
    assert.equal(nextPuzzle(size).id, boards[0].id)
    for (const [variant, board] of boards.entries()) {
      assert.equal(nextPuzzle(size, board.id).id, boards[(variant + 1) % boards.length].id)
      const solutions = solutionFor(size, variant)
      let paths = {}
      for (const [i, pair] of board.pairs.entries()) {
        paths = { ...paths, [pair.id]: [solutions[i][0]] }
        for (const cell of solutions[i].slice(1)) {
          const next = extendPath(board, paths, pair.id, cell)
          assert.notEqual(next, paths, `Puzzle ${board.id}, pair ${pair.id}, cell ${cell}`)
          paths = next
        }
      }
      assert.equal(isSolved(board, paths), true, `Puzzle ${board.id}`)
    }
  }
})

test('5×5 levels vary pair counts and are distinct even after rotations, reflections, or recoloring', () => {
  const boards = PUZZLES.filter(board => board.size === 5)
  assert.deepEqual([...new Set(boards.map(board => board.pairs.length))].sort(), [3, 4, 5])
  const signatures = boards.map(board => {
    const orientations = []
    for (let mirrored = 0; mirrored < 2; mirrored++) {
      for (let turns = 0; turns < 4; turns++) {
        const transform = cell => {
          let row = Math.floor(cell / 5)
          let col = cell % 5
          if (mirrored) col = 4 - col
          for (let i = 0; i < turns; i++) [row, col] = [col, 4 - row]
          return row * 5 + col
        }
        orientations.push(JSON.stringify(board.pairs.map(pair => pair.endpoint.map(transform).sort((a, b) => a - b)).sort((a, b) => a[0] - b[0])))
      }
    }
    return orientations.sort()[0]
  })
  assert.equal(new Set(signatures).size, boards.length)
})

test('answer copies cannot change the fixed catalog or other callers', () => {
  for (const size of SIZES) {
    const original = solutionFor(size, 0)
    const copy = solutionFor(size, 0)
    copy[0][0] = -1
    copy.push([99])
    assert.deepEqual(solutionFor(size, 0), original)
    assert.equal(PUZZLES.find(board => board.size === size).pairs[0].endpoint[0], original[0][0])
  }
})
