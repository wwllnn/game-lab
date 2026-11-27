import { SOLUTIONS } from './layouts.ts'

export type Pair = {
  id: number
  color: string
  endpoint: [number, number]
}

export type Puzzle = {
  id: number
  size: number
  pairs: Pair[]
}

export const SIZES = [5, 7, 9] as const
export type Size = typeof SIZES[number]

const COLORS = ['#dc443b', '#237bd1', '#24946a', '#ad65d5', '#d78a18', '#c8498a', '#169ba5']

/** Copy a fixed answer so callers cannot modify the catalog's routes. */
export function solutionFor(size: number, variant: number): number[][] {
  return SOLUTIONS[size][variant].map(path => [...path])
}

export const PUZZLES: Puzzle[] = SIZES.flatMap(size => SOLUTIONS[size].map((solution, variant) => ({
  id: size * 10 + variant,
  size,
  pairs: solution.map((path, i) => ({
    id: i + 1,
    color: COLORS[i],
    endpoint: [path[0], path[path.length - 1]] as [number, number],
  })),
})))

export function nextPuzzle(size: number, currentId?: number): Puzzle {
  const choices = PUZZLES.filter(puzzle => puzzle.size === size)
  const current = choices.findIndex(puzzle => puzzle.id === currentId)
  return choices[(current + 1) % choices.length]
}
