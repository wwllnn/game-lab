import Leaderboard from '../../components/Leaderboard'
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import GameList from '../../components/GameList'
import GameStatus from '../../components/GameStatus'
import HowToPlay from '../../components/HowToPlay'
import PuzzleResult from '../../components/PuzzleResult'
import { useGameClock } from '../../hooks/useGameClock'
import { formatTime } from '../../utils/formatTime'
import type { GameName } from '../catalog'
import { nextPuzzle, PUZZLES, SIZES, type Puzzle } from './puzzles'
import { extendPath, isConnected, isSolved, startPath, type Paths } from './rules'
import './Colorlink.css'

type Stroke = { pairId: number; before: Paths; pointerId: number | null }

export default function ColorLink({ onSelectGame }: { onSelectGame: (game: GameName) => void }) {
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID())
  const [puzzle, setPuzzle] = useState(() => nextPuzzle(5))
  const [paths, setPaths] = useState<Paths>({})
  const [history, setHistory] = useState<Paths[]>([])
  const [seconds, setSeconds] = useState(0)
  const [selected, setSelected] = useState(0)
  const [drawing, setDrawing] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [completed, setCompleted] = useState<Set<number>>(() => new Set())
  const [message, setMessage] = useState('Start at a numbered dot. Connect matching pairs and fill every square.')
  const board = useRef<HTMLDivElement>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  // Refs let successive pointer events read the latest path before React renders.
  const currentPaths = useRef<Paths>({})
  const stroke = useRef<Stroke | null>(null)
  const { size } = puzzle
  const level = PUZZLES.findIndex(item => item.id === puzzle.id) + 1
  const won = !drawing && isSolved(puzzle, paths)
  const connected = puzzle.pairs.filter(pair => isConnected(pair, paths[pair.id])).length
  const filled = new Set(Object.values(paths).flat()).size
  useGameClock((history.length > 0 || drawing) && !won && !showHelp, elapsed => setSeconds(value => value + elapsed))

  function updatePaths(next: Paths) {
    currentPaths.current = next
    setPaths(next)
  }

  function finish(cancel = false) {
    const current = stroke.current
    if (!current) return
    stroke.current = null
    setDrawing(false)
    if (cancel) updatePaths(current.before)
    else if (currentPaths.current !== current.before) setHistory(previous => [...previous, current.before])
    if (current.pointerId !== null && board.current?.hasPointerCapture(current.pointerId)) {
      board.current.releasePointerCapture(current.pointerId)
    }
    setMessage(cancel ? 'Drawing cancelled.' : 'Wire saved. Drag from its tip to continue, or from its middle to reroute.')
  }

  function begin(cell: number, pointerId: number | null) {
    if (won || showHelp) return false
    finish()
    const next = startPath(puzzle, currentPaths.current, cell)
    if (!next) {
      setMessage('Start at a dot or an existing wire.')
      return false
    }
    stroke.current = { pairId: next.pairId, before: currentPaths.current, pointerId }
    updatePaths(next.paths)
    setDrawing(true)
    setMessage(`Drawing pair ${next.pairId}. Connect to the matching dot.`)
    return true
  }

  function extend(cell: number) {
    const current = stroke.current
    if (!current) return
    const next = extendPath(puzzle, currentPaths.current, current.pairId, cell)
    if (next !== currentPaths.current) {
      updatePaths(next)
      // Complete the final gesture immediately so pointer and keyboard players
      // get the shared win screen without an extra release or Enter press.
      if (isSolved(puzzle, next)) {
        setCompleted(previous => new Set([...previous, puzzle.id]))
        finish()
      }
    }
  }

  function start(nextSize = size, reset = false, chosen?: Puzzle) {
    setSubmissionId(crypto.randomUUID())
    finish(true)
    if (!reset) setPuzzle(chosen ?? nextPuzzle(nextSize, puzzle.id))
    updatePaths({})
    setHistory([])
    setSeconds(0)
    setSelected(0)
    setMessage(reset ? 'Board cleared. Try a new route.' : 'A fresh set of dots. Fill the board!')
  }

  function undo() {
    const previous = history.at(-1)
    if (!previous || drawing || won) return
    updatePaths(previous)
    setHistory(items => items.slice(0, -1))
    setMessage('Last wire undone.')
  }

  function pointerDown(event: PointerEvent<HTMLButtonElement>, cell: number) {
    if (event.button !== 0 || stroke.current?.pointerId != null) return
    event.preventDefault()
    setSelected(cell)
    buttons.current[cell]?.focus({ preventScroll: true })
    if (begin(cell, event.pointerId)) board.current?.setPointerCapture(event.pointerId)
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    if (stroke.current?.pointerId !== event.pointerId) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const col = Math.floor((event.clientX - bounds.left) / bounds.width * size)
    const row = Math.floor((event.clientY - bounds.top) / bounds.height * size)
    if (col < 0 || col >= size || row < 0 || row >= size) return
    // Fill skipped squares during fast straight drags; never guess a diagonal turn.
    const current = stroke.current
    if (!current) return
    const tail = currentPaths.current[current.pairId].at(-1)!
    const cell = row * size + col
    if (Math.floor(tail / size) !== row && tail % size !== col) return
    const step = Math.floor(tail / size) === row ? Math.sign(cell - tail) : Math.sign(cell - tail) * size
    if (!step) return
    for (let nextCell = tail + step; step > 0 ? nextCell <= cell : nextCell >= cell; nextCell += step) {
      const before = currentPaths.current
      extend(nextCell)
      if (before === currentPaths.current) break
    }
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || showHelp || stroke.current?.pointerId != null) return
    if (event.key === 'Escape') {
      event.preventDefault()
      finish(true)
      return
    }
    const offsets: Record<string, [number, number]> = {
      ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
    }
    const offset = offsets[event.key]
    if (!offset) return
    event.preventDefault()
    const row = Math.floor(selected / size) + offset[0]
    const col = selected % size + offset[1]
    if (row < 0 || row >= size || col < 0 || col >= size) return
    const cell = row * size + col
    setSelected(cell)
    buttons.current[cell]?.focus()
    if (!won) extend(cell)
  }

  function activate(cell: number) {
    if (stroke.current) finish()
    else begin(cell, null)
  }

  return (
    <main id="top" className="colorlink-game">
      <section className="intro">
        <div className="eyebrow"><span className="eyebrow-line" /> FIND YOUR CONNECTION <span className="eyebrow-line" /></div>
        <h1>Color Link<span className="title-dot">.</span></h1>
        <p>A pair of dots. A winding wire. Everything connected.</p>
      </section>
      <div className="game-layout">
        <section className="game-column" aria-label="Color Link game">
          <div className="mode-bar" role="group" aria-label="Board size">
            {SIZES.map(option => <button key={option} className={`mode-button${size === option ? ' active' : ''}`}
              aria-pressed={size === option} onClick={() => start(option)}>{option} × {option}</button>)}
          </div>
          <div className="game-card">
            <div className="game-card-top">
              <div><span className="aside-kicker">NO LOOSE ENDS</span><h2>{won ? 'All connected.' : 'Make a connection.'}</h2></div>
              <button className="new-game" onClick={() => start()}>New puzzle ↗</button>
            </div>
            <div className="stats-row">
              <div className="stat"><div><span className="stat-label">TIME</span><strong>{formatTime(seconds)}</strong></div></div>
              <div className="stat"><div><span className="stat-label">PAIRS</span><strong>{connected}/{puzzle.pairs.length}</strong></div></div>
              <div className="stat"><div><span className="stat-label">FILLED</span><strong>{Math.round(filled / (size * size) * 100)}%</strong></div></div>
            </div>
            <div className="colorlink-play">
              <div className="board-meta"><GameStatus status={won ? 'won' : filled ? 'playing' : 'ready'} wonLabel="ALL CONNECTED" /><span>{size} × {size}</span></div>
              <div className="colorlink-board-layout">
              <div ref={board} className="colorlink-board" role="group" aria-label="Color Link board. Arrow keys move. Enter or Space starts, resumes, or saves a wire. Escape cancels."
                style={{ '--link-size': size } as CSSProperties} onKeyDown={keyDown} onPointerMove={pointerMove}
                onPointerUp={event => { if (stroke.current?.pointerId === event.pointerId) finish() }}
                onPointerCancel={event => { if (stroke.current?.pointerId === event.pointerId) finish(true) }}
                onLostPointerCapture={event => { if (stroke.current?.pointerId === event.pointerId) finish(true) }}>
                {Array.from({ length: size * size }, (_, cell) => {
                  const pair = puzzle.pairs.find(item => item.endpoint.includes(cell))
                  const owner = puzzle.pairs.find(item => paths[item.id]?.includes(cell))
                  return <button key={cell} ref={element => { buttons.current[cell] = element }}
                    className="colorlink-cell" tabIndex={selected === cell ? 0 : -1} aria-disabled={won}
                    aria-label={`Row ${Math.floor(cell / size) + 1}, column ${cell % size + 1}: ${pair ? `dot ${pair.id}` : owner ? `wire ${owner.id}` : 'empty'}`}
                    onFocus={() => setSelected(cell)} onPointerDown={event => pointerDown(event, cell)}
                    onClick={event => { if (event.detail === 0 && !won) activate(cell) }}>
                    {pair && <span className="colorlink-dot" style={{ backgroundColor: pair.color }} aria-hidden="true">{pair.id}</span>}
                  </button>
                })}
                <svg className="colorlink-wires" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
                  {puzzle.pairs.map(pair => <polyline key={pair.id} stroke={pair.color}
                    points={(paths[pair.id] ?? []).map(cell => `${cell % size + .5},${Math.floor(cell / size) + .5}`).join(' ')} />)}
                </svg>
              </div>
          <section className="colorlink-levels" aria-labelledby="colorlink-level-title">
            <span className="aside-kicker">CURRENT LEVEL</span>
            <h3 id="colorlink-level-title">Level {level}<span> / {PUZZLES.length}</span></h3>
            <p>{completed.size} of {PUZZLES.length} completed</p>
            {SIZES.map(boardSize => (
              <div className="colorlink-level-group" key={boardSize} role="group" aria-label={`${boardSize} by ${boardSize} levels`}>
                <span className="colorlink-level-size">{boardSize} × {boardSize}</span>
                <div className="colorlink-level-buttons">
                  {PUZZLES.filter(item => item.size === boardSize).map(item => {
                    const number = PUZZLES.indexOf(item) + 1
                    const active = item.id === puzzle.id
                    const solved = completed.has(item.id)
                    return <button key={item.id} className={`colorlink-level-button${active ? ' active' : ''}`}
                      aria-current={active ? 'step' : undefined}
                      aria-label={`Level ${number}, ${boardSize} by ${boardSize}${solved ? ', completed' : ''}`}
                      onClick={() => { if (!active) start(item.size, false, item) }}>
                      {number}
                    </button>
                  })}
                </div>
              </div>
            ))}
          </section>
              </div>
              <div className="colorlink-actions">
                <button onClick={undo} disabled={!history.length || drawing || won}>Undo</button>
                <button onClick={() => start(size, true)}>Reset board</button>
              </div>
              <p className="colorlink-message" role="status">{won ? 'Every pair connected. Every square filled. Beautiful!' : connected === puzzle.pairs.length ? 'All pairs connected! Reroute wires to fill the remaining squares.' : message}</p>
              <p className="colorlink-note">Drag from a dot or wire, or use arrows and Enter. Numbers identify matching colors.</p>
            </div>
          </div>
        </section>
        <aside className="sidebar">
          <Leaderboard key={submissionId} game="colorlink" mode={String(puzzle.id)} label={`${size} × ${size} · Level ${level}`}
            result={won ? { value: seconds, submissionId } : undefined} />

          <div className="tip-card"><span className="tip-icon" aria-hidden="true">⌁</span><span className="aside-kicker">A QUICK REMINDER</span>
            <h3>Leave no<br />square behind.</h3><p>Connect matching dots without crossing wires. Every square belongs to a wire. Drag backward to shorten a route.</p>
            <button onClick={() => { finish(); setShowHelp(true) }}>How to play →</button>
          </div>
          <GameList activeGame="colorlink" onSelectGame={onSelectGame} />
          <div className="tiny-note"><span aria-hidden="true">ⓘ</span><span>Pick any level to start fresh. New puzzle cycles through the current size. Level completion lasts until you reload or switch games.</span></div>
        </aside>
      </div>
      <div className="how-strip">
        <div><span className="how-number">01</span><strong>PAIR</strong><span>Find matching dots</span></div>
        <div><span className="how-number">02</span><strong>CONNECT</strong><span>Draw without crossing</span></div>
        <div><span className="how-number">03</span><strong>FILL</strong><span>Use every square</span></div>
      </div>
      {showHelp && <HowToPlay description="Join each matching pair with a wire and fill the entire grid. Any valid solution counts."
        instructions={[
          { title: 'Start at a dot', description: 'Drag from a numbered dot toward its matching dot. Wires move horizontally or vertically, never diagonally.' },
          { title: 'Keep wires separate', description: 'Wires cannot cross or share squares, or pass through another pair’s dots. The numbers help distinguish colors.' },
          { title: 'Change your route', description: 'Drag backward along the current wire to shorten it. Drag from a wire?s tip to continue it, or from its middle to redraw the remaining part. Start at either dot to redraw that pair. Undo reverses a whole drawing; Reset board clears every wire.' },
          { title: 'Play with the keyboard', description: 'Use arrow keys to choose a dot or wire, then Enter or Space to start or resume drawing. Arrows extend the wire. Enter or Space saves it; Escape restores the previous wire. Fill every square and connect every pair to win.' },
        ]} onClose={() => setShowHelp(false)} />}
      {won && <PuzzleResult description="You joined every pair and filled the whole board." time={formatTime(seconds)} hints={0}
        detail={{ label: 'GRID', value: `${size} × ${size}` }} onReplay={() => start()} />}
    </main>
  )
}
