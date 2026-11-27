import test from 'node:test'
import assert from 'node:assert/strict'
import { hasCorneredCrate, isSolved, movePlayer, parseLevel } from '../src/games/sokoban/rules.ts'
import { DIFFICULTIES, LEVELS } from '../src/games/sokoban/levels.ts'
import { ADVANCED_SOLUTIONS } from './helpers/sokoban-solutions.mjs'

test('walking and pushing preserve the original board and underlying goals', () => {
  const level = parseLevel(LEVELS[0].map)
  const original = structuredClone(level)
  const walked = movePlayer(level, 'up')
  assert.deepEqual(walked.player, { row: 1, col: 4 })
  assert.equal(walked.crates, level.crates)
  const pushed = movePlayer(level, 'left')
  assert.deepEqual(pushed.player, { row: 2, col: 3 })
  assert.deepEqual(pushed.crates, [{ row: 2, col: 2 }])
  assert.equal(isSolved(level), false)
  assert.equal(isSolved(pushed), true)
  const pushedOff = movePlayer(pushed, 'left')
  assert.equal(isSolved(pushedOff), false)
  assert.deepEqual(pushedOff.goals, level.goals)
  assert.deepEqual(level, original)
})

test('walls, board edges, and crates block illegal moves', () => {
  const wall = parseLevel(['#####', '#@$.#', '#####'])
  assert.equal(movePlayer(wall, 'up'), wall)
  const atGoal = movePlayer(wall, 'right')
  assert.equal(movePlayer(atGoal, 'right'), atGoal)
  const pair = parseLevel(['########', '#@$$ ..#', '########'])
  assert.equal(movePlayer(pair, 'right'), pair)
  const edge = parseLevel(['@$ .'])
  assert.equal(movePlayer(edge, 'left'), edge)
})

test('combined symbols preserve goals and corner warnings exclude crates on goals', () => {
  const level = parseLevel(['#######', '#+* $ #', '# $ . #', '#######'])
  assert.equal(level.goals.length, 3)
  assert.deepEqual(level.player, { row: 1, col: 1 })
  assert.equal(hasCorneredCrate(parseLevel(['#####', '#* @#', '#####'])), false)
  assert.equal(hasCorneredCrate(parseLevel(['#####', '#$@.#', '#####'])), true)
})

test('malformed level maps are rejected before play', () => {
  for (const map of [[], ['###', '##'], ['@$'], ['@$.@'], ['?@$.'], [' $.']]) {
    assert.throws(() => parseLevel(map))
  }
})

test('difficulties have distinct nonempty level collections', () => {
  assert.deepEqual(DIFFICULTIES.map(difficulty => LEVELS.filter(level => level.difficulty === difficulty).length), [5, 5, 6])
  assert.ok(LEVELS.every(level => DIFFICULTIES.includes(level.difficulty)))
})

// Explore legal pushes, walking to each side of a crate first.
// This verifies every shipped level can actually be completed with the real movement rules.
function solve(initial) {
  const directions = ['up', 'down', 'left', 'right']
  const key = level => {
    const reachable = new Map([[level.player.row * level.width + level.player.col, []]])
    const queue = [level]
    for (let i = 0; i < queue.length; i++) {
      for (const direction of directions) {
        const next = movePlayer(queue[i], direction)
        if (next === queue[i] || next.crates !== level.crates) continue
        const cell = next.player.row * level.width + next.player.col
        if (reachable.has(cell)) continue
        const prior = queue[i].player.row * level.width + queue[i].player.col
        reachable.set(cell, [...reachable.get(prior), direction])
        queue.push(next)
      }
    }
    const crates = level.crates.map(p => p.row * level.width + p.col).sort((a, b) => a - b)
    return { signature: crates.join(',') + ':' + Math.min(...reachable.keys()), reachable }
  }
  const queue = [{ level: initial, path: [] }]
  const seen = new Set([key(initial).signature])
  for (let i = 0; i < queue.length && i < 30000; i++) {
    const { level, path } = queue[i]
    if (isSolved(level)) return path
    const { reachable } = key(level)
    for (const [cell, walk] of reachable) {
      const standing = { ...level, player: { row: Math.floor(cell / level.width), col: cell % level.width } }
      for (const direction of directions) {
        const next = movePlayer(standing, direction)
        if (next.crates === level.crates) continue
        if (hasCorneredCrate(next)) continue
        const signature = key(next).signature
        if (seen.has(signature)) continue
        seen.add(signature)
        queue.push({ level: next, path: [...path, ...walk, direction] })
      }
    }
  }
  return null
}

test('every level has a legal solution and starts unfinished', () => {
  assert.equal(new Set(LEVELS.map(level => level.name)).size, LEVELS.length)
  for (const entry of LEVELS) {
    const level = parseLevel(entry.map)
    assert.equal(isSolved(level), false, entry.name)
    const route = ADVANCED_SOLUTIONS[entry.name]
    const directions = { U: 'up', D: 'down', L: 'left', R: 'right' }
    const solution = route ? [...route].map(step => directions[step]) : solve(level)
    assert.ok(solution, `${entry.name} must be solvable`)
    const completed = solution.reduce((board, direction) => movePlayer(board, direction), level)
    assert.equal(isSolved(completed), true, entry.name)
  }
})

test('advanced solution routes include at least ten legal crate pushes', () => {
  const directions = { U: 'up', D: 'down', L: 'left', R: 'right' }
  for (const [name, route] of Object.entries(ADVANCED_SOLUTIONS)) {
    const entry = LEVELS.find(level => level.name === name)
    assert.ok(entry, name)
    let level = parseLevel(entry.map)
    const original = structuredClone(level)
    let pushes = 0
    for (const step of route) {
      const next = movePlayer(level, directions[step])
      assert.notEqual(next, level, `${name}: ${step} must be a legal move`)
      if (next.crates !== level.crates) pushes++
      level = next
    }
    assert.ok(pushes >= 10, `${name}: ${pushes} pushes`)
    assert.ok(isSolved(level), name)
    assert.deepEqual(parseLevel(entry.map), original, 'Playing must not change the level definition')
  }
})
