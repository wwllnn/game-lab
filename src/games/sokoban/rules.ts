export type Direction = 'up' | 'down' | 'left' | 'right'
export type Position = { row: number; col: number }
export type Level = {
  walls: Position[]
  goals: Position[]
  crates: Position[]
  player: Position
  width: number
  height: number
}

// Read fixed terrain and movable objects separately so goals survive movement.
export function parseLevel(map: string[]): Level {
  const width = map[0]?.length ?? 0
  if (!width || map.some(row => row.length !== width)) {
    throw new Error('A level must be a nonempty rectangle.')
  }
  const walls: Position[] = []
  const goals: Position[] = []
  const crates: Position[] = []
  let player: Position | null = null

  for (let row = 0; row < map.length; row++) {
    for (let col = 0; col < width; col++) {
      const symbol = map[row][col]
      const position = { row, col }
      switch (symbol) {
        case '#':
          walls.push(position)
          break
        case '.':
          goals.push(position)
          break
        case '$':
          crates.push(position)
          break
        case '@':
        case '+':
          if (player) throw new Error('A level needs exactly one player.')
          player = position
          if (symbol === '+') goals.push(position)
          break
        case '*':
          crates.push(position)
          goals.push(position)
          break
        case ' ':
          break
        default:
          throw new Error('Unknown level symbol.')
      }
    }
  }
  if (!player) throw new Error('A level needs a player.')
  if (!crates.length || crates.length !== goals.length) {
    throw new Error('A level needs equal, nonzero numbers of crates and goals.')
  }
  return { walls, goals, crates, player, width, height: map.length }
}

// Blocked moves return the same object; successful moves return a new board.
export function movePlayer(level: Level, direction: Direction): Level {
  const movement = {
    up: { row: -1, col: 0 },
    down: { row: 1, col: 0 },
    left: { row: 0, col: -1 },
    right: { row: 0, col: 1 },
  }[direction]
  const nextPosition = {
    row: level.player.row + movement.row,
    col: level.player.col + movement.col,
  }
  if (isBlocked(level, nextPosition)) return level

  const crateIndex = level.crates.findIndex(crate => samePosition(crate, nextPosition))
  if (crateIndex === -1) return { ...level, player: nextPosition }

  const crateDestination = {
    row: nextPosition.row + movement.row,
    col: nextPosition.col + movement.col,
  }
  const blockedByCrate = level.crates.some(crate => samePosition(crate, crateDestination))
  if (isBlocked(level, crateDestination) || blockedByCrate) {
    return level
  }
  const crates = [...level.crates]
  crates[crateIndex] = crateDestination
  return { ...level, player: nextPosition, crates }
}

// Every crate must be on a goal.
export function isSolved(level: Level): boolean {
  return level.crates.every(crate => level.goals.some(goal => samePosition(crate, goal)))
}

// A crate in a wall corner cannot be pushed out again, unless it is already on a goal.
export function hasCorneredCrate(level: Level): boolean {
  return level.crates.some(crate => {
    if (level.goals.some(goal => samePosition(crate, goal))) return false
    const blockedAbove = isBlocked(level, { row: crate.row - 1, col: crate.col })
    const blockedBelow = isBlocked(level, { row: crate.row + 1, col: crate.col })
    const blockedLeft = isBlocked(level, { row: crate.row, col: crate.col - 1 })
    const blockedRight = isBlocked(level, { row: crate.row, col: crate.col + 1 })
    return (blockedAbove || blockedBelow) && (blockedLeft || blockedRight)
  })
}

export function samePosition(first: Position, second: Position): boolean {
  return first.row === second.row && first.col === second.col
}

function isBlocked(level: Level, position: Position): boolean {
  const outsideBoard =
    position.row < 0 ||
    position.row >= level.height ||
    position.col < 0 ||
    position.col >= level.width

  return outsideBoard || level.walls.some(wall => samePosition(wall, position))
}
