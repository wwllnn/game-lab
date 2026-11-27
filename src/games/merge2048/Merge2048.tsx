import Leaderboard from '../../components/Leaderboard'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import GameList from '../../components/GameList'
import type { GameName } from '../catalog'
import GameStatus from '../../components/GameStatus'
import Fireworks from '../../components/Fireworks'
import {
  addRandomTile,
  canMove,
  canTakeTurn,
  GOALS,
  hasWon,
  moveBoard,
  newBoard,
  rotateOuterRing,
  swapTiles,
  teleportTile,
  type Board,
  type Direction,
  type Goal,
  type Position,
  type RotationDirection,
  type TileSlide,
} from './rules'
import HowToPlay from '../../components/HowToPlay'
import { useModalDialog } from '../../hooks/useModalDialog'
import './Merge2048.css'

type Status = 'playing' | 'won' | 'lost'
type PowerUp = 'teleport' | 'swap' | 'rotate'
// State saved before a turn for Undo.
type TurnSnapshot = {
  description: string
  board: Board
  score: number
  continued: boolean
  teleportUsed: boolean
  swapUsed: boolean
  rotateUsed: boolean
}
type Animation = {
  turn: number
  sliding: boolean
  slides: TileSlide[]
  merged: Position[]
  spawned: Position | null
  powerUpTiles: Position[]
}

const SLIDE_DURATION = 70

function Merge2048({ onSelectGame }: { onSelectGame: (game: GameName) => void }) {
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID())
  // Game state and temporary interface state.
  const [goal, setGoal] = useState<Goal>(2048)
  const [board, setBoard] = useState(newBoard)
  const [score, setScore] = useState(0)
  const [status, setStatus] = useState<Status>('playing')
  const [continued, setContinued] = useState(false)
  const [animation, setAnimation] = useState<Animation>({
    turn: 0,
    sliding: false,
    slides: [],
    merged: [],
    spawned: null,
    powerUpTiles: [],
  })
  const [powerUp, setPowerUp] = useState<PowerUp | null>(null)
  const [selectedTile, setSelectedTile] = useState<Position | null>(null)
  const [teleportUsed, setTeleportUsed] = useState(false)
  const [swapUsed, setSwapUsed] = useState(false)
  const [rotateUsed, setRotateUsed] = useState(false)
  const [history, setHistory] = useState<TurnSnapshot[]>([])
  const [showHowTo, setShowHowTo] = useState(false)
  const [resultReady, setResultReady] = useState(false)
  const [resultDismissed, setResultDismissed] = useState(false)
  const [announcement, setAnnouncement] = useState('New game ready. Use arrow keys or swipe.')
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  // Every successful turn adds one Undo entry.
  const moves = history.length

  // Labels and visibility based on the current state.
  const showResult = status !== 'playing' && resultReady && !resultDismissed
  const resultButton = useRef<HTMLButtonElement>(null)
  const resultDialog = useModalDialog(showResult, resultButton)
  const teleportMode = powerUp === 'teleport'
  const swapMode = powerUp === 'swap'
  const rotateMode = powerUp === 'rotate'
  let powerUpLabel = 'Rotate ring'
  if (teleportMode) powerUpLabel = 'Teleport'
  else if (swapMode) powerUpLabel = 'Swap'
  let powerUpHint = 'Choose a numbered tile. Press Escape to cancel.'
  if (selectedTile && teleportMode) powerUpHint = 'Now choose an empty space. Press Escape to cancel.'
  else if (selectedTile && swapMode) powerUpHint = 'Choose a tile with a different number. Press Escape to cancel.'
  else if (rotateMode) powerUpHint = 'Choose a direction. Press Escape to cancel.'

  let controlsLabel = 'ARROW KEYS OR SWIPE'
  if (rotateMode) controlsLabel = 'CHOOSE A ROTATION DIRECTION'
  else if (teleportMode) controlsLabel = 'SELECT A TILE, THEN AN EMPTY SPACE'
  else if (swapMode) controlsLabel = 'SELECT TWO NUMBERED TILES'

  // Apply a slide, save Undo, add a tile, and check the result.
  function move(direction: Direction) {
    if (status !== 'playing' || showHowTo || animation.sliding || powerUp) return

    const moved = moveBoard(board, direction)
    if (!moved.changed) return

    const { board: nextBoard, spawned } = addRandomTile(moved.board)
    const nextScore = score + moved.points
    const sliding = !window.matchMedia('(prefers-reduced-motion: reduce)').matches

    setHistory((previous) => [...previous, {
      description: `Move ${direction}`,
      board, score, continued, teleportUsed, swapUsed, rotateUsed,
    }])
    setBoard(nextBoard)
    setScore(nextScore)

    setAnimation((previous) => ({
      turn: previous.turn + 1,
      sliding,
      slides: sliding ? moved.slides : [],
      merged: moved.merged,
      spawned,
      powerUpTiles: [],
    }))

    if (!continued && hasWon(nextBoard, goal)) {
      setStatus('won')
      setAnnouncement(`You reached ${goal}!`)
    } else if (!canTakeTurn(nextBoard, { teleportUsed, swapUsed, rotateUsed })) {
      setStatus('lost')
      setAnnouncement('No moves left. Game over.')
    } else {
      setAnnouncement(`Moved ${direction}. Score ${nextScore}.`)
    }
  }

  // Finish the slide animation.
  useEffect(() => {
    if (!animation.sliding) return

    const timer = window.setTimeout(() => {
      setAnimation((previous) => ({ ...previous, sliding: false, slides: [] }))
    }, SLIDE_DURATION)

    return () => window.clearTimeout(timer)
  }, [animation.sliding, animation.turn])

  // Refresh the keyboard listener after each render so it uses the current game state.
  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (showHowTo || showResult) return
      if (event.key === 'Escape') {
        if (powerUp) cancelPowerUp()
        return
      }
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return

      const keys: Record<string, Direction> = {
        ArrowUp: 'up',
        ArrowDown: 'down',
        ArrowLeft: 'left',
        ArrowRight: 'right',
        w: 'up',
        s: 'down',
        a: 'left',
        d: 'right',
      }
      const direction = keys[event.key]
      if (!direction) return

      event.preventDefault()
      move(direction)
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  // Show results after the final animation.
  useEffect(() => {
    if (status === 'playing') return
    const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500
    const timer = window.setTimeout(() => setResultReady(true), delay)
    return () => window.clearTimeout(timer)
  }, [status])

  // Reset the game, keeping the current goal unless another is supplied.
  function newGame(nextGoal: Goal = goal) {
    setSubmissionId(crypto.randomUUID())
    setGoal(nextGoal)
    setBoard(newBoard())
    setScore(0)

    setStatus('playing')
    setContinued(false)
    setAnimation({ turn: 0, sliding: false, slides: [], merged: [], spawned: null, powerUpTiles: [] })
    setPowerUp(null)
    setSelectedTile(null)
    setTeleportUsed(false)
    setSwapUsed(false)
    setRotateUsed(false)
    setHistory([])
    setResultReady(false)
    setResultDismissed(false)
    setAnnouncement('New game ready. Use arrow keys or swipe.')
  }

  // Continue after reaching the goal.
  function keepPlaying() {
    setContinued(true)
    setResultReady(false)
    setResultDismissed(false)
    setStatus(canTakeTurn(board, { teleportUsed, swapUsed, rotateUsed }) ? 'playing' : 'lost')
  }

  // Clear the selection without using the power-up.
  function cancelPowerUp() {
    setPowerUp(null)
    setSelectedTile(null)
    setAnnouncement('Power-up cancelled.')
  }

  // Restore the previous turn.
  function undoLastTurn() {
    const previousTurn = history[history.length - 1]
    if (!previousTurn || showHowTo) return

    setBoard(previousTurn.board)
    setScore(previousTurn.score)

    setContinued(previousTurn.continued)
    setTeleportUsed(previousTurn.teleportUsed)
    setSwapUsed(previousTurn.swapUsed)
    setRotateUsed(previousTurn.rotateUsed)
    setStatus('playing')
    setAnimation({ turn: 0, sliding: false, slides: [], merged: [], spawned: null, powerUpTiles: [] })
    setPowerUp(null)
    setSelectedTile(null)
    setResultReady(false)
    setResultDismissed(false)
    setHistory((previous) => previous.slice(0, -1))
    setAnnouncement('Last move undone. Keep playing.')
  }

  // Select a power-up, or cancel it if already selected.
  function togglePowerUp(mode: PowerUp) {
    if (status !== 'playing' || showHowTo || animation.sliding) return
    if (mode === 'teleport' && teleportUsed) return
    if (mode === 'swap' && swapUsed) return
    if (mode === 'rotate' && rotateUsed) return
    if (powerUp === mode) {
      cancelPowerUp()
      return
    }

    setPowerUp(mode)
    setSelectedTile(null)
    if (mode === 'rotate') {
      setAnnouncement('Rotate ring ready. Choose clockwise or counterclockwise.')
    } else if (mode === 'teleport') {
      setAnnouncement('Teleport ready. Select a numbered tile.')
    } else {
      setAnnouncement('Swap ready. Select a numbered tile.')
    }
  }

  // Rotate the outside tiles and consume one rotation use.
  function rotateRing(direction: RotationDirection) {
    if (!rotateMode || rotateUsed || status !== 'playing' || showHowTo || animation.sliding) return

    const rotated = rotateOuterRing(board, direction)
    if (!rotated.changed) {
      setAnnouncement('The outer ring would stay the same. Rotate is still available.')
      return
    }

    const sliding = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setHistory((previous) => [...previous, {
      description: `Rotate ${direction}`,
      board, score, continued, teleportUsed, swapUsed, rotateUsed,
    }])
    setBoard(rotated.board)

    setRotateUsed(true)
    setPowerUp(null)
    setSelectedTile(null)
    setAnimation((previous) => ({
      turn: previous.turn + 1,
      sliding,
      slides: sliding ? rotated.slides : [],
      merged: [],
      spawned: null,
      powerUpTiles: [],
    }))

    if (!canTakeTurn(rotated.board, { teleportUsed, swapUsed, rotateUsed: true })) {
      setStatus('lost')
      setAnnouncement('Outer ring rotated. No moves left. Game over.')
    } else {
      setAnnouncement(`Outer ring rotated 90 degrees ${direction}.`)
    }
  }

  // Select a source tile, then teleport it or swap it.
  function handlePowerUpCell(row: number, col: number) {
    if ((!teleportMode && !swapMode) || status !== 'playing' || showHowTo || animation.sliding) return

    const value = board[row][col]
    if (samePosition(selectedTile, row, col)) {
      setSelectedTile(null)
      setAnnouncement('Selection cleared. Choose a numbered tile.')
      return
    }
    if (value !== 0 && (!selectedTile || teleportMode)) {
      setSelectedTile({ row, col })
      if (teleportMode) {
        setAnnouncement(`Selected ${value} tile. Choose an empty space.`)
      } else {
        setAnnouncement(`Selected ${value} tile. Choose a tile with a different number.`)
      }
      return
    }

    if (!selectedTile) return
    const target = { row, col }
    const nextBoard = teleportMode
      ? teleportTile(board, selectedTile, target)
      : swapTiles(board, selectedTile, target)
    if (!nextBoard) {
      setAnnouncement('Choose a numbered tile with a different value.')
      return
    }

    const selectedValue = board[selectedTile.row][selectedTile.col]
    setHistory((previous) => [...previous, {
      description: teleportMode
        ? `Teleport ${selectedValue} to row ${row + 1}, column ${col + 1}`
        : `Swap ${selectedValue} and ${value}`,
      board, score, continued, teleportUsed, swapUsed, rotateUsed,
    }])
    setBoard(nextBoard)

    setAnimation((previous) => ({
      turn: previous.turn + 1,
      sliding: false,
      slides: [],
      merged: [],
      spawned: null,
      powerUpTiles: teleportMode ? [target] : [selectedTile, target],
    }))
    setPowerUp(null)
    setSelectedTile(null)
    if (teleportMode) setTeleportUsed(true)
    else setSwapUsed(true)

    if (!canTakeTurn(nextBoard, { teleportUsed: teleportUsed || teleportMode, swapUsed: swapUsed || swapMode, rotateUsed })) {
      setStatus('lost')
      setAnnouncement('Tiles swapped. No moves left. Game over.')
    } else if (teleportMode) {
      setAnnouncement(`Teleported ${nextBoard[row][col]} tile to row ${row + 1}, column ${col + 1}.`)
    } else {
      setAnnouncement('Tiles swapped. Keep playing.')
    }
  }

  // Ignore small gestures and move along the larger swipe direction.
  function endSwipe(x: number, y: number) {
    if (!touchStart.current) return
    const differenceX = x - touchStart.current.x
    const differenceY = y - touchStart.current.y
    touchStart.current = null

    if (Math.max(Math.abs(differenceX), Math.abs(differenceY)) < 30) return
    if (Math.abs(differenceX) > Math.abs(differenceY)) {
      move(differenceX > 0 ? 'right' : 'left')
    } else {
      move(differenceY > 0 ? 'down' : 'up')
    }
  }

  return (
    <div className="merge-game">
      <main id="top">
        <section className="intro">
          <div className="eyebrow">
            <span className="eyebrow-line" /> THE CLASSICS, REIMAGINED{' '}
            <span className="eyebrow-line" />
          </div>
          <h1>
            2048<span className="title-dot">.</span>
          </h1>
          <p>Slide. Combine. Chase that next big number.</p>
        </section>

        <section className="game-layout merge-layout" aria-label="2048 game">
          <div className="game-column">
            <div className="mode-bar" role="group" aria-label="Choose target tile">
              {GOALS.map((option) => (
                <button
                  className={`mode-button${goal === option ? ' active' : ''}`}
                  onClick={() => newGame(option)}
                  aria-pressed={goal === option}
                  key={option}
                >
                  {option}
                </button>
              ))}
            </div>
            <div className="game-card merge-card">
              <div className="game-card-top">
                <div>
                  <div className="card-kicker">NUMBER GAME · 4 × 4 GRID</div>
                  <h2>
                    {status === 'won'
                      ? `You made ${goal}!`
                      : status === 'lost'
                        ? 'No moves left'
                        : `Build to ${goal}`}
                  </h2>
                </div>
                <button className="new-game" onClick={() => newGame()}>
                  <span aria-hidden="true">↻</span> New game
                </button>
              </div>

              <div className="merge-stats" aria-label="Game stats">
                <div className="stat">
                  <div>
                    <span className="stat-label">SCORE</span>
                    <strong>{score}</strong>
                  </div>
                </div>
                <div className="stat">
                  <div>
                    <span className="stat-label">MOVES</span>
                    <strong>{moves}</strong>
                  </div>
                </div>
              </div>

              <div className="merge-board-section">
                  {powerUp && (
                    <div className="merge-teleport-banner" role="region" aria-label={`${powerUpLabel} mode`}>
                      <div>
                        <strong>{powerUpLabel} mode</strong>
                        <p>{powerUpHint}</p>
                        {rotateMode && (
                          <div className="merge-rotate-options" role="group" aria-label="Rotation direction">
                            <button onClick={() => rotateRing('clockwise')}>Clockwise</button>
                            <button onClick={() => rotateRing('counterclockwise')}>Counterclockwise</button>
                          </div>
                        )}
                      </div>
                      <button onClick={cancelPowerUp}>Cancel</button>
                    </div>
                  )}
                <div className="board-meta">
                  <GameStatus status={status} wonLabel="GOAL REACHED!" />
                  <span>{status === 'playing' && !canMove(board) ? 'NO SLIDES LEFT ? USE A POWER-UP' : controlsLabel}</span>
                </div>

                <div className="merge-board-and-history">
                  <div
                    className="merge-board"
                    role="grid"
                    aria-label={`${goal} mode board`}
                    style={{ '--slide-duration': `${SLIDE_DURATION}ms` } as CSSProperties}
                    onTouchStart={(event) => {
                      const touch = event.touches[0]
                      touchStart.current = { x: touch.clientX, y: touch.clientY }
                    }}
                    onTouchCancel={() => { touchStart.current = null }}
                    onTouchEnd={(event) => {
                      const touch = event.changedTouches[0]
                      endSwipe(touch.clientX, touch.clientY)
                    }}
                  >
                    {/* Draw each row and cell. */}
                    {board.map((values, row) => (
                      <div className="merge-row" role="row" key={row}>
                        {values.map((value, col) => {
                          const displayedValue = animation.sliding ? 0 : value
                          const spawned = !animation.sliding && samePosition(animation.spawned, row, col)
                          const merged = !animation.sliding && animation.merged.some((position) =>
                            samePosition(position, row, col),
                          )
                          const highlighted = animation.powerUpTiles.some((position) => samePosition(position, row, col))
                          const selected = powerUp !== null && samePosition(selectedTile, row, col)
                          let destination = false
                          if (selectedTile && teleportMode) destination = value === 0
                          else if (selectedTile && swapMode) {
                            destination = value !== 0 && value !== board[selectedTile.row][selectedTile.col]
                          }
  
                          return (
                            <div
                              className={`merge-tile${displayedValue > 8192 ? ' value-high' : ''} value-${displayedValue}${spawned ? ' spawned' : ''}${merged ? ' merged' : ''}${highlighted ? ' teleported' : ''}${selected ? ' teleport-selected' : ''}${destination ? ' teleport-destination' : ''}`}
                              role="gridcell"
                              aria-label={`Row ${row + 1}, column ${col + 1}: ${value || 'empty'}`}
                              key={`${row}-${col}-${spawned || merged || highlighted ? animation.turn : ''}`}
                            >
                              {(teleportMode || swapMode) && !animation.sliding ? (
                                <button
                                  className="merge-teleport-cell"
                                  onClick={() => handlePowerUpCell(row, col)}
                                  disabled={value === 0 && (swapMode || !selectedTile)}
                                  aria-pressed={selected}
                                  aria-label={
                                    value === 0
                                      ? `Move selected tile to empty row ${row + 1}, column ${col + 1}`
                                      : swapMode && selectedTile && !selected
                                        ? `Swap selected tile with ${value} at row ${row + 1}, column ${col + 1}`
                                      : `Select ${value} tile at row ${row + 1}, column ${col + 1}`
                                  }
                                >
                                  {value || ''}
                                </button>
                              ) : (
                                displayedValue || ''
                              )}
                            </div>
                          )
                        })}
                      </div>
                    ))}
                    {/* Draw moving tiles over the board during a slide. */}
                    {animation.sliding && (
                      <div className="merge-sliding-tiles" aria-hidden="true">
                        {animation.slides.map((slide) => {
                          const merging = animation.merged.some((position) =>
                            samePosition(position, slide.to.row, slide.to.col),
                          )
  
                          return (
                            <div
                              className={`merge-tile${slide.value > 8192 ? ' value-high' : ''} value-${slide.value}`}
                              style={
                                {
                                  gridRow: slide.from.row + 1,
                                  gridColumn: slide.from.col + 1,
                                  '--slide-x': slideDistance(slide.to.col - slide.from.col),
                                  '--slide-y': slideDistance(slide.to.row - slide.from.row),
                                  '--slide-scale': merging ? 0.8 : 1,
                                } as CSSProperties
                              }
                              key={`${slide.from.row}-${slide.from.col}`}
                            >
                              {slide.value}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                  <section className="merge-history" aria-labelledby="merge-history-title">
                    <div className="merge-history-header">
                      <h3 id="merge-history-title">Recent moves</h3>
                      <button
                        className="merge-teleport-button"
                        onClick={undoLastTurn}
                        disabled={history.length === 0}
                      >
                        Undo
                      </button>
                    </div>
                    <p className="merge-history-hint">Last 10 moves</p>
                    {history.length === 0 ? (
                      <p className="merge-history-empty">Your moves will appear here.</p>
                    ) : (
                      <ol className="merge-history-list" reversed start={moves}>
                        {history.slice(-10).reverse().map((turn, index) => (
                          <li key={moves - index}>{turn.description}</li>
                        ))}
                      </ol>
                    )}
                  </section>
                </div>

                <div className="merge-powerup">
                  <button
                    className={`merge-teleport-button${teleportMode ? ' active' : ''}`}
                    onClick={() => togglePowerUp('teleport')}
                    disabled={teleportUsed || status !== 'playing'}
                    aria-pressed={teleportMode}
                  >
                    Teleport tile <span>{teleportUsed ? 'USED' : '1 USE'}</span>
                  </button>
                  <button
                    className={`merge-teleport-button${swapMode ? ' active' : ''}`}
                    onClick={() => togglePowerUp('swap')}
                    disabled={swapUsed || status !== 'playing'}
                    aria-pressed={swapMode}
                  >
                    Swap tiles <span>{swapUsed ? 'USED' : '1 USE'}</span>
                  </button>
                  <button
                    className={`merge-teleport-button${rotateMode ? ' active' : ''}`}
                    onClick={() => togglePowerUp('rotate')}
                    disabled={rotateUsed || status !== 'playing'}
                    aria-pressed={rotateMode}
                    title="Choose a direction to rotate the outer ring"
                  >
                    Rotate ring <span>{rotateUsed ? 'USED' : '1 USE'}</span>
                  </button>
                  <p>{powerUp ? powerUpHint : 'One use of each power-up per game. Power-ups can rescue a blocked board.'}</p>
                </div>
                <p className="merge-instruction">Matching tiles combine when they meet.</p>
                <div className="merge-controls" aria-label="Move tiles">
                  <button className="up" onClick={() => move('up')} aria-label="Move up">
                    ↑
                  </button>
                  <button className="left" onClick={() => move('left')} aria-label="Move left">
                    ←
                  </button>
                  <button className="down" onClick={() => move('down')} aria-label="Move down">
                    ↓
                  </button>
                  <button className="right" onClick={() => move('right')} aria-label="Move right">
                    →
                  </button>
                </div>
              </div>

              <div className="merge-card-bottom">
                <button className="control-button" onClick={() => setShowHowTo(true)}>
                  <span aria-hidden="true">ⓘ</span> How to play
                </button>
                <span>REACH {goal} TO WIN</span>
              </div>
            </div>
          </div>

          <aside className="sidebar">
            <Leaderboard key={submissionId} game="merge2048" mode={String(goal)} label={`${goal} goal`} metric="score"
              result={status === 'lost' ? { value: score, submissionId } : undefined} />
            <div className="tip-card">
              <span className="tip-icon">✳</span>
              <span className="aside-kicker">A QUICK REMINDER</span>
              <h3>
                Plan your
                <br />
                next move.
              </h3>
              <p>Every move slides all tiles. Matching numbers merge into one bigger tile.</p>
              <button onClick={() => setShowHowTo(true)}>
                How to play <span aria-hidden="true">→</span>
              </button>
            </div>
            <GameList activeGame="merge2048" onSelectGame={onSelectGame} />
            <div className="tiny-note">
              <span aria-hidden="true">ⓘ</span>
              <span>Only moves that change the board create a new tile.</span>
            </div>
          </aside>
        </section>

        <section className="how-strip" aria-label="Quick controls">
          <div>
            <span className="how-number">01 /</span>
            <strong>SLIDE</strong>
            <span>Use keys or swipe</span>
          </div>
          <div>
            <span className="how-number">02 /</span>
            <strong>MERGE</strong>
            <span>Match equal numbers</span>
          </div>
          <div>
            <span className="how-number">03 /</span>
            <strong>WIN</strong>
            <span>Reach the {goal} tile</span>
          </div>
        </section>
      </main>

      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>

      {/* Instructions dialog. */}
      {showHowTo && (
        <HowToPlay
          onClose={() => setShowHowTo(false)}
          description="Slide every tile in one direction. Equal tiles merge, and a new tile appears after each successful move."
          instructions={[
            { title: 'Move', description: 'Use arrow keys, WASD, swipe, or the on-screen arrows.' },
            { title: 'Combine', description: 'Two matching tiles merge once per move, adding their new value to your score.' },
            { title: `Reach ${goal}`, description: `Make a ${goal} tile to win. You can keep playing afterward.` },
            { title: 'Teleport', description: 'Once per game, select a numbered tile and then an empty space. Teleporting does not merge tiles or create a new tile.' },
            { title: 'Swap', description: 'Once per game, select two tiles with different numbers to exchange their positions. Swapping does not merge tiles or create a new tile.' },
            { title: 'Undo', description: 'Undo as many moves as you like, even after winning or losing. Each undo restores the previous board, score, and move count. Undoing a power-up also restores its use.' },
            { title: 'Rotate ring', description: 'Once per game, choose clockwise or counterclockwise to rotate the outer ring 90 degrees, moving each side to the next side. The four inner cells stay in place. Rotation does not merge tiles or create a new tile.' },
          ]}
        />
      )}

      {/* Win or loss dialog. */}
      {showResult && (
        <dialog
          ref={resultDialog}
          className="instructions-backdrop puzzle-result-backdrop"
          aria-labelledby="merge-result-title"
          aria-describedby="merge-result-description"
          onCancel={(event) => { event.preventDefault(); setResultDismissed(true) }}
        >
          {status === 'won' && <Fireworks />}
          <section
            className={`result-dialog result-${status}`}
          >
            <div className="result-emblem" aria-hidden="true">
              {status === 'won' ? goal : '×'}
            </div>
            <span className="result-kicker">{status === 'won' ? 'GOAL REACHED' : 'GAME OVER'}</span>
            <h2 id="merge-result-title">{status === 'won' ? 'You made it!' : 'No moves left.'}</h2>
            <p id="merge-result-description">
              {status === 'won'
                ? `The ${goal} tile is yours. Keep going or start fresh.`
                : 'Try a new board and reach the target tile.'}
            </p>
            <div className="result-stats">
              <div>
                <span>SCORE</span>
                <strong>{score}</strong>
              </div>
              <div>
                <span>MOVES</span>
                <strong>{moves}</strong>
              </div>
            </div>
            <button
              ref={resultButton}
              className="result-primary"
              onClick={status === 'won' ? keepPlaying : () => newGame()}
            >
              {status === 'won' ? 'Keep playing →' : '↻ Play again'}
            </button>
            <button
              className="result-secondary"
              onClick={status === 'won' ? () => newGame() : () => setResultDismissed(true)}
            >
              {status === 'won' ? 'Start a new game' : 'View board →'}
            </button>
            {history.length > 0 && (
              <button className="result-secondary" onClick={undoLastTurn}>
                Undo last move
              </button>
            )}
          </section>
        </dialog>
      )}
    </div>
  )
}

// Convert cell movement into a CSS distance, including gaps.
function slideDistance(cells: number): string {
  if (cells === 0) return '0px'

  const gap = cells > 0 ? ' + var(--grid-gap)' : ' - var(--grid-gap)'
  return `calc(${cells * 100}%${gap.repeat(Math.abs(cells))})`
}

// Check whether a saved position matches this cell.
function samePosition(first: Position | null, row: number, col: number): boolean {
  return first?.row === row && first.col === col
}

export default Merge2048
