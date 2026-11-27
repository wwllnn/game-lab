import test from 'node:test'
import assert from 'node:assert/strict'
import {
  newGame, gameReducer, choosePuzzle, countSolutions, getClues, isSolved, lineComplete, linePatterns,
  puzzlesFor, runs, SIZES, strokeCells,
} from '../src/games/nonograms/rules.ts'

test('clues count filled runs, preserve order, and represent empty lines', () => {
  assert.deepEqual(runs([0, 1, 1, 1, -1, 1, 0]), [3, 1])
  assert.deepEqual(runs([1, 0, 1, 1]), [1, 2])
  assert.deepEqual(runs([0, -1, 0]), [0])
  assert.deepEqual(getClues([1, 1, 0, 1], 2), { rows: [[2], [1]], columns: [[1], [2]] })
  assert.equal(lineComplete([1, 1, 0, 1], [2, 1]), true)
  assert.equal(lineComplete([1, 0, 1, 1], [2, 1]), false)
})

test('every selectable illustration has exactly one solution to its clues', () => {
  for (const size of SIZES) {
    const catalog = puzzlesFor(size)
    const seen = new Set()
    for (const puzzle of catalog) {
      assert.equal(puzzle.solution.length, size * size, puzzle.id)
      assert.ok(puzzle.solution.every(value => value === 0 || value === 1), puzzle.id)
      assert.equal(countSolutions(puzzle), 1, puzzle.id)
      assert.ok(!seen.has(puzzle.solution.join('')), `duplicate picture ${puzzle.id}`)
      seen.add(puzzle.solution.join(''))
    }
  }
})

test('level pictures remain distinct under rotations and reflections', () => {
  for (const size of SIZES) {
    const signatures = puzzlesFor(size).map(puzzle => {
      const orientations = []
      for (let mirror = 0; mirror < 2; mirror++) {
        for (let turn = 0; turn < 4; turn++) {
          const picture = Array(size * size)
          puzzle.solution.forEach((value, cell) => {
            let row = Math.floor(cell / size)
            let col = cell % size
            if (mirror) col = size - 1 - col
            for (let i = 0; i < turn; i++) [row, col] = [col, size - 1 - row]
            picture[row * size + col] = value
          })
          orientations.push(picture.join(''))
        }
      }
      return orientations.sort()[0]
    })
    assert.equal(new Set(signatures).size, signatures.length, `${size}×${size} levels must have different pictures`)
  }
  assert.equal(puzzlesFor(5).length, 10)
})

test('choosing a numbered level starts that exact puzzle with clean state', () => {
  for (const size of SIZES) {
    for (const puzzle of puzzlesFor(size)) {
      const state = newGame(size, undefined, puzzle.id)
      assert.equal(state.puzzle.id, puzzle.id)
      assert.deepEqual(state.marks, Array(size * size).fill(0))
      assert.deepEqual(state.history, [])
      assert.equal(state.seconds, 0)
      assert.equal(state.hints, 0)
    }
  }
})

test('placement solver detects ambiguity and impossible clues', () => {
  assert.deepEqual(linePatterns(3, [1, 1]), [[1, 0, 1]])
  assert.deepEqual(linePatterns(3, [0]), [[0, 0, 0]])
  assert.deepEqual(linePatterns(3, [4]), [])
  assert.equal(countSolutions({ size: 2, rows: [[1], [1]], columns: [[1], [1]] }), 2)
  assert.equal(countSolutions({ size: 2, rows: [[2], [2]], columns: [[0], [2]] }), 0)
})

test('random selection avoids the previous picture', () => {
  for (const size of SIZES) {
    assert.notEqual(choosePuzzle(size, puzzlesFor(size)[0].id, () => 0).id, puzzlesFor(size)[0].id)
    assert.equal(choosePuzzle(size).size, size)
  }
})

test('only filled squares affect victory; crosses are optional and wrong fills prevent it', () => {
  const puzzle = puzzlesFor(5)[0]
  const solution = [...puzzle.solution]
  assert.equal(isSolved(solution, puzzle), true)
  assert.equal(isSolved(solution.map(v => v || -1), puzzle), true)
  assert.equal(isSolved(Array(25).fill(0), puzzle), false)
  const wrong = [...solution]
  wrong[solution.indexOf(0)] = 1
  assert.equal(isSolved(wrong, puzzle), false)
  assert.equal(isSolved(solution.slice(1), puzzle), false)
})

test('a whole stroke is one immutable undo step and no-op strokes do not consume undo', () => {
  const state = newGame(5)
  const marks = [...state.marks]
  for (const i of strokeCells(0, 4, 5)) marks[i] = 1
  const next = gameReducer(state, { type: 'paint', marks })
  assert.deepEqual(state.marks, Array(25).fill(0))
  assert.equal(next.history.length, 1)
  assert.equal(gameReducer(next, { type: 'paint', marks: [...marks] }), next)
  const undone = gameReducer(next, { type: 'undo' })
  assert.deepEqual(undone.marks, state.marks)
  assert.equal(undone.history.length, 0)
  assert.deepEqual(strokeCells(0, 20, 5), [0, 5, 10, 15, 20])
  assert.deepEqual(strokeCells(24, 0, 5), [24, 18, 12, 6, 0])
  assert.deepEqual(strokeCells(3, 3, 5), [3])
})

test('hints correct mistakes, can be undone, and keep an honest hint count', () => {
  let state = newGame(5)
  const wrong = [...state.marks]
  wrong[state.puzzle.solution.indexOf(0)] = 1
  state = gameReducer(state, { type: 'paint', marks: wrong })
  const hinted = gameReducer(state, { type: 'hint' })
  assert.equal(hinted.hints, 1)
  const changed = hinted.marks.findIndex((v, i) => v !== state.marks[i])
  assert.ok(changed >= 0)
  assert.equal(hinted.marks[changed] === 1, hinted.puzzle.solution[changed] === 1)
  const undone = gameReducer(hinted, { type: 'undo' })
  assert.deepEqual(undone.marks, state.marks)
  assert.equal(undone.hints, 1)
})

test('completed puzzles stop the clock and reject edits until a new puzzle starts', () => {
  const state = newGame(5)
  const won = { ...state, marks: [...state.puzzle.solution] }
  for (const action of [{ type: 'hint' }, { type: 'undo' }, { type: 'tick', seconds: 5 }, { type: 'paint', marks: state.marks }]) {
    assert.equal(gameReducer(won, action), won)
  }
  assert.equal(gameReducer(won, { type: 'replace', game: state }), state)
  assert.equal(gameReducer(state, { type: 'tick', seconds: 5 }).seconds, 5)
})

test('undo history stays bounded during long play', () => {
  let state = newGame(5)
  for (let i = 0; i < 120; i++) {
    const marks = [...state.marks]
    marks[0] = i % 2 ? -1 : 1
    state = gameReducer(state, { type: 'paint', marks })
  }
  assert.equal(state.history.length, 100)
})
