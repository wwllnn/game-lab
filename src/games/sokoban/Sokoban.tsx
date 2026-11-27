import Leaderboard from '../../components/Leaderboard'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import GameList from '../../components/GameList'
import GameStatus from '../../components/GameStatus'
import HowToPlay from '../../components/HowToPlay'
import PuzzleResult from '../../components/PuzzleResult'
import { useGameClock } from '../../hooks/useGameClock'
import { formatTime } from '../../utils/formatTime'
import type { GameName } from '../catalog'
import { DIFFICULTIES, LEVELS } from './levels'
import { hasCorneredCrate, isSolved, movePlayer, parseLevel, samePosition, type Direction, type Level, type Position } from './rules'
import './Sokoban.css'

type Turn = { level: Level; pushes: number }

export default function Sokoban({ onSelectGame }: { onSelectGame: (game: GameName) => void }) {
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID())
  const [levelIndex, setLevelIndex] = useState(0)
  const [level, setLevel] = useState(() => parseLevel(LEVELS[0].map))
  // A fresh layer on restart prevents pieces sliding across from the previous layout.
  const [boardVersion, setBoardVersion] = useState(0)
  const [history, setHistory] = useState<Turn[]>([])
  const [pushes, setPushes] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [completed, setCompleted] = useState<Set<number>>(() => new Set())
  const [showHowTo, setShowHowTo] = useState(false)
  const [message, setMessage] = useState('Push every crate onto a goal. You can push, but never pull.')
  const board = useRef<HTMLDivElement>(null)
  const moves = history.length
  const placed = level.crates.filter(crate => level.goals.some(goal => samePosition(crate, goal))).length
  const won = placed === level.crates.length
  const cornered = hasCorneredCrate(level)
  const difficulty = LEVELS[levelIndex].difficulty
  const difficultyLabel = difficulty[0].toUpperCase() + difficulty.slice(1)
  const availableLevels = LEVELS.map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.difficulty === difficulty)
  const levelNumber = availableLevels.findIndex(item => item.index === levelIndex) + 1
  const lastLevel = levelNumber === availableLevels.length
  const nextLevelIndex = lastLevel ? availableLevels[0].index : availableLevels[levelNumber].index
  const completedCount = availableLevels.filter(({ index }) => completed.has(index)).length

  useGameClock(moves > 0 && !won && !showHowTo, elapsed => setSeconds(current => current + elapsed))

  // Only successful moves count and create an Undo snapshot.
  function move(direction: Direction) {
    if (won || showHowTo) return
    const next = movePlayer(level, direction)
    if (next === level) {
      setMessage('That way is blocked. Try another direction.')
      return
    }
    const pushed = next.crates !== level.crates
    setHistory(previous => [...previous, { level, pushes }])
    setLevel(next)
    if (pushed) setPushes(pushes + 1)
    if (isSolved(next)) {
      setCompleted(previous => new Set([...previous, levelIndex]))
      setMessage('Every crate is home. Level complete!')
    } else {
      setMessage(pushed ? 'Crate pushed. Plan where you will stand for the next push.' : `Moved ${direction}.`)
    }
  }

  function undo() {
    if (showHowTo) return
    const previous = history.at(-1)
    if (!previous) return
    setLevel(previous.level)
    setPushes(previous.pushes)
    setHistory(current => current.slice(0, -1))
    setMessage('Last move undone.')
    board.current?.focus({ preventScroll: true })
  }

  // Restart and level selection both create a fresh board without saved progress.
  function start(index: number) {
    setSubmissionId(crypto.randomUUID())
    setBoardVersion(previous => previous + 1)
    setLevelIndex(index)
    setLevel(parseLevel(LEVELS[index].map))
    setHistory([])
    setPushes(0)
    setSeconds(0)
    setMessage('A fresh board. Get behind a crate to push it.')
    board.current?.focus({ preventScroll: true })
  }

  // Listen across the screen, even when the board does not have focus.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (document.querySelector('dialog[open]')) return
      const directions: Record<string, Direction> = {
        ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
        w: 'up', s: 'down', a: 'left', d: 'right',
      }
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
      const direction = directions[key]
      if (direction) {
        event.preventDefault()
        move(direction)
      } else if (key === 'z' || key === 'u' || key === 'Backspace') {
        event.preventDefault()
        undo()
      } else if (key === 'r') {
        event.preventDefault()
        start(levelIndex)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  // Object types choose the visual layer; goal terrain remains under crates and the player.
  function cellAt(position: Position) {
    const matches = (other: Position) => samePosition(position, other)
    const goal = level.goals.some(matches)
    const crate = level.crates.some(matches)
    const player = matches(level.player)
    const wall = level.walls.some(matches)
    let label = 'floor'
    if (wall) label = 'wall'
    else if (player) label = goal ? 'player on goal' : 'player'
    else if (crate) label = goal ? 'crate on goal' : 'crate'
    else if (goal) label = 'goal'
    return { goal, wall, label }
  }

  return (
    <main id="top" className="sokoban-game">
      <section className="intro">
        <div className="eyebrow"><span className="eyebrow-line" /> A PLACE FOR EVERYTHING <span className="eyebrow-line" /></div>
        <h1>Sokoban<span className="title-dot">.</span></h1>
        <p>A little space. A few crates. Think one push ahead.</p>
      </section>
      <div className="game-layout">
        <section className="game-column" aria-label="Sokoban game">
          <div className="mode-bar" role="group" aria-label="Difficulty">
            {DIFFICULTIES.map(option => (
              <button key={option} className={`mode-button${difficulty === option ? ' active' : ''}`}
                aria-pressed={difficulty === option}
                onClick={() => start(LEVELS.findIndex(entry => entry.difficulty === option))}>
                {option[0].toUpperCase() + option.slice(1)}
              </button>
            ))}
          </div>
          <div className="game-card">
            <div className="game-card-top">
              <div><span className="aside-kicker">{difficultyLabel.toUpperCase()} · LEVEL {levelNumber} / {availableLevels.length}</span><h2>{LEVELS[levelIndex].name}</h2></div>
              <button className="new-game" onClick={() => start(levelIndex)}>↻ Restart</button>
            </div>
            <div className="stats-row">
              <div className="stat"><div><span className="stat-label">MOVES</span><strong>{moves}</strong></div></div>
              <div className="stat"><div><span className="stat-label">PUSHES</span><strong>{pushes}</strong></div></div>
              <div className="stat"><div><span className="stat-label">TIME</span><strong>{formatTime(seconds)}</strong></div></div>
            </div>
            <div className="sokoban-play">
              <div className="board-meta"><GameStatus status={won ? 'won' : 'playing'} wonLabel="DELIVERY COMPLETE" /><span>{placed} / {level.goals.length} CRATES HOME</span></div>
              <div className="sokoban-board-layout">
                <div className="sokoban-board-column">
                  <div
                    ref={board} className={`sokoban-board${won ? ' solved' : ''}`} tabIndex={0}
                    role="group" aria-label={`${difficultyLabel} level ${levelNumber}: ${LEVELS[levelIndex].name}. Arrow keys or WASD move. Z undoes. R restarts.`}
                    style={{ '--columns': level.width } as CSSProperties}
                    onPointerDown={() => board.current?.focus({ preventScroll: true })}
                  >
                    {Array.from({ length: level.width * level.height }, (_, index) => {
                      const position = { row: Math.floor(index / level.width), col: index % level.width }
                      const cell = cellAt(position)
                      return (
                        <div key={index} className={`sokoban-cell${cell.wall ? ' wall' : ''}`}
                          aria-label={`Row ${position.row + 1}, column ${position.col + 1}: ${cell.label}`}>
                          {cell.goal && <span className="sokoban-goal" aria-hidden="true" />}
                        </div>
                      )
                    })}
                    {/* Keep pieces mounted so CSS can slide them between their old and new positions. */}
                    <div key={boardVersion} className="sokoban-pieces" aria-hidden="true">
                      {level.crates.map((crate, index) => {
                        const home = level.goals.some(goal => samePosition(crate, goal))
                        return (
                          <div key={index} className="sokoban-piece" style={{ '--x': crate.col, '--y': crate.row } as CSSProperties}>
                            <span className={`sokoban-crate${home ? ' home' : ''}`}>{home ? '✓' : '×'}</span>
                          </div>
                        )
                      })}
                      <div key="player" className="sokoban-piece" style={{ '--x': level.player.col, '--y': level.player.row } as CSSProperties}>
                        <span className="sokoban-player"><span /></span>
                      </div>
                    </div>
                  </div>
                  <div className="sokoban-legend" aria-label="Board legend">
                    <span><span className="sokoban-player" aria-hidden="true"><span /></span> You</span>
                    <span><span className="sokoban-crate" aria-hidden="true">×</span> Crate</span>
                    <span><span className="sokoban-goal" aria-hidden="true" /> Goal</span>
                  </div>
                  <div className="sokoban-controls" role="group" aria-label="Move player">
                    <button className="up" onClick={() => move('up')} disabled={won} aria-label="Move up">↑</button>
                    <button className="left" onClick={() => move('left')} disabled={won} aria-label="Move left">←</button>
                    <button className="down" onClick={() => move('down')} disabled={won} aria-label="Move down">↓</button>
                    <button className="right" onClick={() => move('right')} disabled={won} aria-label="Move right">→</button>
                  </div>
                  <div className="sokoban-actions">
                    <button className="control-button" onClick={undo} disabled={!history.length}>↶ Undo</button>
                    <button className="control-button" onClick={() => start(levelIndex)}>↻ Restart</button>
                    <button className="control-button" onClick={() => setShowHowTo(true)}>How to play</button>
                    {won && <button className="control-button" onClick={() => start(nextLevelIndex)}>{lastLevel ? `Replay ${difficultyLabel}` : 'Next level →'}</button>}
                  </div>
                  <p className="sokoban-message" role="status">{cornered ? 'A crate is stuck in a corner. Undo a move or restart to try another route.' : message}</p>
                  <p className="sokoban-shortcuts">Arrow keys / WASD · On-screen arrows · Z to undo · R to restart</p>
                </div>
                <section className="sokoban-levels" aria-labelledby="sokoban-level-title">
                  <span className="aside-kicker">CHOOSE A DELIVERY</span>
                  <h2 id="sokoban-level-title">Level {levelNumber}<span> / {availableLevels.length}</span></h2>
                  <p>{completedCount} of {availableLevels.length} completed this visit</p>
                  <div className="sokoban-level-grid">
                    {availableLevels.map(({ entry, index }, groupIndex) => (
                      <button key={entry.name} className={`sokoban-level${index === levelIndex ? ' active' : ''}`} aria-current={index === levelIndex ? 'step' : undefined}
                        title={entry.name} aria-label={`${difficultyLabel} level ${groupIndex + 1}: ${entry.name}${completed.has(index) ? ', completed' : ''}`} onClick={() => start(index)}>
                        {groupIndex + 1}
                        {completed.has(index) && <span className="sokoban-level-check" aria-hidden="true">✓</span>}
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          </div>

        </section>
        <aside className="sidebar">
          <Leaderboard key={submissionId} game="sokoban" mode={String(levelIndex)} label={LEVELS[levelIndex].name} metric="moves"
            result={won ? { value: moves, submissionId } : undefined} />
          <div className="tip-card"><span className="tip-icon" aria-hidden="true">✳</span><span className="aside-kicker">A QUICK REMINDER</span><h3>Leave yourself<br />a way around.</h3><p>Crates only move when you stand behind them. Keep corners clear unless a goal belongs there.</p><button onClick={() => setShowHowTo(true)}>How to play <span aria-hidden="true">→</span></button></div>
          <GameList activeGame="sokoban" onSelectGame={onSelectGame} />
          <div className="tiny-note">Every level is solvable. Undo as often as you like. Progress lasts for this visit.</div>
        </aside>
      </div>
      <div className="how-strip"><div><span className="how-number">01</span><strong>PLAN</strong><span>Find your route</span></div><div><span className="how-number">02</span><strong>PUSH</strong><span>One crate at a time</span></div><div><span className="how-number">03</span><strong>PARK</strong><span>Fill every goal</span></div></div>
      {showHowTo && <HowToPlay description="Push every crate onto a marked goal. You can push one crate at a time, but you can never pull."
        instructions={[
          { title: 'Move around', description: 'Use arrow keys or WASD to move; no need to click the board first. You can also click or tap the on-screen direction buttons.' },
          { title: 'Get behind a crate', description: 'Walk into a crate to push it. The space behind it must be free. Walls and other crates block your push.' },
          { title: 'Watch the corners', description: 'A crate pushed into a corner cannot be pulled back out. Corner warnings catch simple traps, but other arrangements can also get stuck.' },
          { title: 'Try another route', description: 'Undo or press Z to reverse a move, including after solving. Restart or press R to reset the current level. Blocked moves do not count.' },
          { title: 'Make every delivery', description: 'Put all crates on goals to finish. Choose Easy, Medium, or Hard for a different set of levels, then pick a numbered delivery. Checkmarks track completed levels during this visit; progress is not saved after leaving.' },
        ]} onClose={() => setShowHowTo(false)} />}
      {won && <PuzzleResult description={`${difficultyLabel} delivery ${levelNumber} complete: ${LEVELS[levelIndex].name}. ${lastLevel ? 'You finished this difficulty. Try another difficulty or aim for fewer moves.' : 'Every crate is in place. Ready for the next delivery?'}`}
        time={formatTime(seconds)} secondaryStat={{ label: 'PUSHES', value: pushes }} detail={{ label: 'MOVES', value: String(moves) }}
        replayLabel={lastLevel ? `Replay ${difficultyLabel} →` : 'Next level →'} onReplay={() => start(nextLevelIndex)} />}
    </main>
  )
}
