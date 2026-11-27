export type Difficulty = 'easy' | 'medium' | 'hard'
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard']
export const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9]
export type Puzzle = { givens: number[]; solution: number[] }

// Check whether two cells share a row, column, or 3-by-3 box.
export function peers(a: number, b: number): boolean {
  return Math.floor(a / 9) === Math.floor(b / 9) || a % 9 === b % 9 ||
    (Math.floor(a / 27) === Math.floor(b / 27) && Math.floor(a % 9 / 3) === Math.floor(b % 9 / 3))
}

// Find the numbers allowed in a cell by its row, column, and box.
export function candidates(board: number[], index: number): number[] {
  return DIGITS.filter(value => !board.some((other, i) => i !== index && other === value && peers(i, index)))
}

// Find all cells containing repeated numbers in a row, column, or box.
export function conflicts(board: number[]): Set<number> {
  const result = new Set<number>()
  board.forEach((value, i) => {
    if (value && board.some((other, j) => i !== j && value === other && peers(i, j))) result.add(i)
  })
  return result
}

// Count solutions on a copy of the board, stopping at the limit (normally two).
export function countSolutions(input: number[], limit = 2): number {
  // Repeated numbers make the current board invalid, so it has no solutions.
  if (conflicts(input).size) return 0
  // Try numbers on a copy so solving does not change the actual puzzle.
  const board = [...input]

  // Try numbers in the empty cell with the fewest choices, backing up when stuck.
  function search(): number {
    // -1 means no empty cell has been chosen yet; start with all digits as choices.
    let index = -1
    let options = DIGITS
    for (let i = 0; i < 81; i++) {
      // Existing numbers stay fixed during this search attempt.
      if (board[i]) continue
      const available = candidates(board, i)
      // An empty cell with no allowed number means this attempt cannot work.
      if (!available.length) return 0
      // Pick the first empty cell, or a cell with fewer choices to reduce guessing.
      if (index === -1 || available.length < options.length) {
        index = i
        options = available
        // One choice is enough to proceed; zero-choice dead ends are caught during search.
        if (options.length === 1) break
      }
    }
    // No empty cells remain, so this attempt found one complete solution.
    if (index === -1) return 1

    let count = 0
    for (const value of options) {
      // Place one candidate, then search the remaining cells and count their solutions.
      board[index] = value
      count += search()
      // Normally stop at two: that is enough to prove the puzzle is not unique.
      if (count >= limit) break
    }
    // Undo this trial placement so the earlier search call can try another number.
    board[index] = 0
    // Return at most the requested limit, even if branches found more solutions.
    return Math.min(count, limit)
  }
  // Start the recursive search and return its solution count.
  return search()
}

// Return a randomly reordered copy without changing the original array.
function shuffled(items: number[], random: () => number): number[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

// Build a valid answer board, then remove clues while keeping exactly one solution.
export function createPuzzle(difficulty: Difficulty, random = Math.random): Puzzle {
  const groups = [0, 1, 2]
  // Shuffle row or column indexes while preserving their groups of three.
  const order = () => shuffled(groups, random).flatMap(group => shuffled(groups, random).map(i => group * 3 + i))
  const rows = order()
  const cols = order()
  const digits = shuffled(DIGITS, random)
  const solution = rows.flatMap(row => cols.map(col => digits[(row * 3 + Math.floor(row / 3) + col) % 9]))
  const givens = [...solution]
  const target = { easy: 60, medium: 42, hard: 34 }[difficulty]
  let remaining = 81
  for (const index of shuffled(Array.from({ length: 81 }, (_, i) => i), random)) {
    const value = givens[index]
    givens[index] = 0
    if (countSolutions(givens) !== 1) givens[index] = value
    else remaining--
    if (remaining <= target) break
  }
  return { givens, solution }
}
