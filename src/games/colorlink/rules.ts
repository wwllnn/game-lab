import type { Pair, Puzzle } from './puzzles'

export type Paths = Record<number, number[]>

/** Dots restart a wire; existing wire cells resume or trim its saved route. */
export function startPath(puzzle: Puzzle, paths: Paths, cell: number): { pairId: number; paths: Paths } | null {
  const endpoint = puzzle.pairs.find(pair => pair.endpoint.includes(cell))
  if (endpoint) return { pairId: endpoint.id, paths: { ...paths, [endpoint.id]: [cell] } }
  const owner = puzzle.pairs.find(pair => paths[pair.id]?.includes(cell))
  if (!owner) return null
  const path = paths[owner.id]
  const index = path.indexOf(cell)
  return {
    pairId: owner.id,
    paths: index === path.length - 1 ? paths : { ...paths, [owner.id]: path.slice(0, index + 1) },
  }
}

export function areAdjacent(a: number, b: number, size: number): boolean {
  return Math.abs(Math.floor(a / size) - Math.floor(b / size)) + Math.abs(a % size - b % size) === 1
}

export function isConnected(pair: Pair, path: number[] = []): boolean {
  return path.length >= 2 && (
    path[0] === pair.endpoint[0] && path.at(-1) === pair.endpoint[1] ||
    path[0] === pair.endpoint[1] && path.at(-1) === pair.endpoint[0]
  )
}

/** An invalid move returns the same object; a valid move creates a new one. */
export function extendPath(puzzle: Puzzle, paths: Paths, pairId: number, cell: number): Paths {
  const pair = puzzle.pairs.find(item => item.id === pairId)
  const path = paths[pairId]
  if (!pair || !path?.length || !Number.isInteger(cell) || cell < 0 || cell >= puzzle.size ** 2) return paths
  const previous = path.indexOf(cell)
  if (previous >= 0) {
    if (previous === path.length - 1) return paths
    return { ...paths, [pairId]: path.slice(0, previous + 1) }
  }
  if (isConnected(pair, path) || !areAdjacent(path[path.length - 1], cell, puzzle.size)) return paths
  if (puzzle.pairs.some(other => other.id !== pairId && other.endpoint.includes(cell))) return paths
  if (Object.entries(paths).some(([id, wire]) => Number(id) !== pairId && wire.includes(cell))) return paths
  return { ...paths, [pairId]: [...path, cell] }
}

export function isSolved(puzzle: Puzzle, paths: Paths): boolean {
  const occupied = new Set<number>()
  for (const pair of puzzle.pairs) {
    const path = paths[pair.id] ?? []
    if (!isConnected(pair, path)) return false
    for (let i = 0; i < path.length; i++) {
      const cell = path[i]
      if (!Number.isInteger(cell) || cell < 0 || cell >= puzzle.size ** 2 || occupied.has(cell)) return false
      if (i > 0 && !areAdjacent(path[i - 1], cell, puzzle.size)) return false
      occupied.add(cell)
    }
  }
  return occupied.size === puzzle.size ** 2
}
