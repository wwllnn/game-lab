import Leaderboard from '../../components/Leaderboard'
import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from 'react'
import GameList from '../../components/GameList'
import GameStatus from '../../components/GameStatus'
import HowToPlay from '../../components/HowToPlay'
import PuzzleResult from '../../components/PuzzleResult'
import { useGameClock } from '../../hooks/useGameClock'
import { formatTime } from '../../utils/formatTime'
import type { GameName } from '../catalog'
import {
  SUITS, canAutoFinish, drawStock, foundationMove, isRed, isWon, movableCards,
  moveCards, newDeal, nextFoundationMove, suggestMove,
  type Card, type Destination, type DrawCount, type Game, type Source, type SuggestedMove,
} from './rules'
import './Solitaire.css'

const SYMBOLS = { clubs: '♣', diamonds: '♦', spades: '♠', hearts: '♥' }

export default function Solitaire({ onSelectGame }: { onSelectGame: (game: GameName) => void }) {
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID())
  const [game, setGame] = useState(newDeal)
  const [initialDeal, setInitialDeal] = useState(game)
  const [history, setHistory] = useState<Game[]>([])
  const [selected, setSelected] = useState<Source | null>(null)
  const [hint, setHint] = useState<SuggestedMove | null>(null)
  const [seconds, setSeconds] = useState(0)
  const [showHowTo, setShowHowTo] = useState(false)
  const [autoFinishing, setAutoFinishing] = useState(false)
  const [message, setMessage] = useState('Select a card, then its destination. You can also drag cards and stacks.')
  const dragSource = useRef<Source | null>(null)
  const won = isWon(game)
  const moves = history.length
  const home = game.foundations.reduce((total, pile) => total + pile.length, 0)
  const canFinish = canAutoFinish(game)

  useGameClock(moves > 0 && !won && !showHowTo, elapsed => setSeconds(current => current + elapsed))

  // Save one snapshot per action, including draws and each automatic foundation move.
  function commit(next: Game, announcement: string) {
    if (next === game) return
    setHistory(previous => [...previous, game])
    setGame(next)
    setSelected(null)
    setHint(null)
    setMessage(isWon(next) ? 'All 52 cards are home. You won!' : announcement)
    if (isWon(next)) setAutoFinishing(false)
  }

  function draw() {
    if (won || showHowTo || autoFinishing) return
    commit(drawStock(game), game.stock.length ? `Drew ${Math.min(game.drawCount, game.stock.length)} ${game.drawCount === 1 || game.stock.length === 1 ? 'card' : 'cards'}.` : 'Waste recycled into the stock.')
    setSelected(null)
    setHint(null)
  }

  function reset(next: Game, announcement: string) {
    setSubmissionId(crypto.randomUUID())
    setGame(next)
    setHistory([])
    setSelected(null)
    setHint(null)
    setSeconds(0)
    setAutoFinishing(false)
    dragSource.current = null
    setMessage(announcement)
  }

  function deal(drawCount: DrawCount = game.drawCount) {
    const next = newDeal(drawCount)
    setInitialDeal(next)
    reset(next, `New draw-${drawCount} deal. Look for Aces and uncover the face-down cards.`)
  }

  function undo() {
    if (showHowTo) return
    const previous = history.at(-1)
    if (!previous) return
    setGame(previous)
    setHistory(current => current.slice(0, -1))
    setSelected(null)
    setHint(null)
    setAutoFinishing(false)
    setMessage('Last action undone.')
  }

  function place(destination: Destination, source: Source | null = selected) {
    if (!source || won || showHowTo || autoFinishing) return false
    const next = moveCards(game, source, destination)
    if (next === game) {
      setMessage(destination.type === 'foundation' ? 'Foundations build Ace to King in the same suit.' : 'Build downward in alternating colors. Only Kings fill empty columns.')
      return false
    }
    commit(next, destination.type === 'foundation' ? 'Card moved to its foundation.' : 'Cards moved. Any newly uncovered card is turned over automatically.')
    return true
  }

  function choose(source: Source) {
    if (won || showHowTo || autoFinishing) return
    if (selected && sameSource(selected, source)) {
      setSelected(null)
      setHint(null)
      return
    }
    // Clicking a column or foundation after selecting a card tries that destination first.
    if (selected && source.type !== 'waste' && place({ type: source.type, pile: source.pile })) return
    const cards = movableCards(game, source)
    if (!cards.length) return
    setSelected(source)
    setHint(null)
    setMessage(`Selected ${cardName(cards[0])}${cards.length > 1 ? ` and ${cards.length - 1} following cards` : ''}. Choose a column or foundation.`)
  }

  function sendHome(source: Source) {
    if (won || showHowTo || autoFinishing) return
    const move = foundationMove(game, source)
    if (move) place(move.destination, move.source)
    else setMessage('That card cannot move to a foundation yet.')
  }

  function beginDrag(event: DragEvent<HTMLButtonElement>, source: Source) {
    if (won || autoFinishing || !movableCards(game, source).length) {
      event.preventDefault()
      return
    }
    dragSource.current = source
    setSelected(source)
    setHint(null)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', cardName(movableCards(game, source)[0]))
  }

  function allowDrop(event: DragEvent<HTMLElement>, destination: Destination) {
    const source = dragSource.current
    if (source && moveCards(game, source, destination) !== game) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
    }
  }

  function drop(event: DragEvent<HTMLElement>, destination: Destination) {
    event.preventDefault()
    const source = dragSource.current
    dragSource.current = null
    if (source) place(destination, source)
  }

  function findMove() {
    const move = suggestMove(game)
    setHint(move)
    setSelected(move?.source ?? null)
    if (move) {
      const card = movableCards(game, move.source)[0]
      setMessage(`Try ${cardName(card)} on ${move.destination.type === 'tableau' ? `column ${move.destination.pile + 1}` : 'its foundation'}.`)
    } else {
      setMessage(game.stock.length || game.waste.length ? 'No useful move is visible. Draw from the stock or recycle the waste.' : 'No move found. Try Undo or a new deal.')
    }
  }

  // Automatic completion is optional and only available after every hidden card is revealed.
  useEffect(() => {
    if (!autoFinishing || won || showHowTo) return
    const move = nextFoundationMove(game)
    if (!move) return
    const timer = window.setTimeout(() => {
      commit(moveCards(game, move.source, move.destination), 'Moving cards to the foundations…')
    }, 140)
    return () => window.clearTimeout(timer)
  })

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return
      if (event.ctrlKey || event.altKey || event.metaKey || document.querySelector('dialog[open]')) return
      const key = event.key.toLowerCase()
      if (key === 'escape') {
        setSelected(null)
        setHint(null)
        setAutoFinishing(false)
      } else if (key === 'z') {
        event.preventDefault()
        undo()
      } else if (key === 'd') {
        event.preventDefault()
        draw()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  function selectedCard(source: Source) {
    if (!selected) return false
    if (source.type === 'tableau' && selected.type === 'tableau') {
      return source.pile === selected.pile && source.card >= selected.card
    }
    return sameSource(selected, source)
  }

  function targetClass(destination: Destination) {
    const allowed = selected && moveCards(game, selected, destination) !== game
    const suggested = hint?.destination.type === destination.type && hint.destination.pile === destination.pile
    return `${allowed ? ' legal-target' : ''}${suggested ? ' suggested-target' : ''}`
  }

  function renderCard(card: Card, source: Source, disabled = false) {
    return <PlayingCard key={card.id} card={card} selected={!disabled && selectedCard(source)} disabled={disabled || won || autoFinishing}
      onClick={() => choose(source)} onDoubleClick={() => sendHome(source)} onDragStart={event => beginDrag(event, source)}
      onDragEnd={() => { dragSource.current = null }} />
  }

  return (
    <main id="top" className="solitaire-game">
      <section className="intro">
        <div className="eyebrow"><span className="eyebrow-line" /> A GOOD HAND, A LITTLE PATIENCE <span className="eyebrow-line" /></div>
        <h1>Solitaire<span className="title-dot">.</span></h1>
        <p>Uncover the possibilities. Put every suit in its place.</p>
      </section>
      <div className="game-layout">
        <section className="game-column" aria-label="Klondike Solitaire game">
          <div className="mode-bar" role="group" aria-label="Cards drawn from stock" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            {([1, 3] as const).map(count => <button key={count} className={`mode-button${game.drawCount === count ? ' active' : ''}`}
              aria-pressed={game.drawCount === count} onClick={() => deal(count)}>Draw {count === 1 ? 'one' : 'three'}</button>)}
          </div>
          <div className="game-card">
            <div className="game-card-top"><div><span className="aside-kicker">THE ORIGINAL PATIENCE GAME</span><h2>{won ? 'A perfect finish.' : 'Make your next move.'}</h2></div><button className="new-game" onClick={() => deal()}>New deal ↗</button></div>
            <div className="stats-row">
              <div className="stat"><div><span className="stat-label">MOVES</span><strong>{moves}</strong></div></div>
              <div className="stat"><div><span className="stat-label">FOUNDATIONS</span><strong>{home} / 52</strong></div></div>
              <div className="stat"><div><span className="stat-label">TIME</span><strong>{formatTime(seconds)}</strong></div></div>
            </div>
            <div className="solitaire-play">
              <div className="board-meta"><GameStatus status={won ? 'won' : moves ? 'playing' : 'ready'} wonLabel="ALL CARDS HOME" /><span>KLONDIKE · DRAW {game.drawCount}</span></div>
              <div className="solitaire-board" role="group" aria-label="Solitaire board. Select a card then a destination, or drag a card or stack.">
                <div className="solitaire-top-labels" aria-hidden="true"><span>STOCK · {game.stock.length}</span><span>WASTE · {game.waste.length}</span><span>FOUNDATIONS · A TO K</span></div>
                <div className="solitaire-top">
                  <button className={`solitaire-stock${game.stock.length ? ' solitaire-card-back' : ' solitaire-empty'}`} onClick={draw}
                    disabled={won || autoFinishing || (!game.stock.length && !game.waste.length)}
                    aria-label={game.stock.length ? `Draw ${game.drawCount} from stock, ${game.stock.length} cards left` : game.waste.length ? 'Recycle waste into stock' : 'Stock is empty'}>
                    <span aria-hidden="true">{game.stock.length ? '✳' : '↻'}</span>
                  </button>
                  <div className="solitaire-waste" role="group" aria-label="Waste pile; only the top card can move">
                    {!game.waste.length && <div className="solitaire-empty" aria-label="Waste is empty" />}
                    {game.waste.slice(-3).map((card, index, visible) => (
                      <div key={card.id} className="solitaire-waste-card" style={{ '--fan-index': index } as CSSProperties}>
                        {renderCard(card, { type: 'waste' }, index !== visible.length - 1)}
                      </div>
                    ))}
                  </div>
                  {game.foundations.map((pile, index) => {
                    const destination: Destination = { type: 'foundation', pile: index }
                    const top = pile.at(-1)
                    return <div key={SUITS[index]} className={`solitaire-foundation${targetClass(destination)}`} data-foundation={index}
                      onDragOver={event => allowDrop(event, destination)} onDrop={event => drop(event, destination)}>
                      {top ? renderCard(top, { type: 'foundation', pile: index }) : <button className={`solitaire-empty${index === 1 || index === 3 ? ' red' : ''}`}
                        aria-label={`Empty ${SUITS[index]} foundation; place an Ace`} onClick={() => place(destination)} disabled={won || autoFinishing}>
                        <span aria-hidden="true">{SYMBOLS[SUITS[index]]}</span>
                      </button>}
                    </div>
                  })}
                </div>
                <div className="solitaire-tableau">
                  {game.tableau.map((pile, index) => {
                    const destination: Destination = { type: 'tableau', pile: index }
                    return <div key={index} className={`solitaire-column${targetClass(destination)}`} data-column={index} role="group" aria-label={`Column ${index + 1}, ${pile.length} cards`}
                      onDragOver={event => allowDrop(event, destination)} onDrop={event => drop(event, destination)}>
                      {!pile.length && <button className="solitaire-empty" aria-label={`Empty column ${index + 1}; only Kings can be placed here`} onClick={() => place(destination)} disabled={won || autoFinishing}><span aria-hidden="true">K</span></button>}
                      {pile.map((card, cardIndex) => renderCard(card, { type: 'tableau', pile: index, card: cardIndex }))}
                    </div>
                  })}
                </div>
              </div>
              <div className="solitaire-actions">
                <button className="control-button" onClick={undo} disabled={!history.length}>↶ Undo</button>
                <button className="control-button" onClick={() => reset(initialDeal, 'Original deal restored. Try another approach.')}>↻ Restart</button>
                <button className="control-button" onClick={findMove} disabled={won || autoFinishing}>Find a move</button>
                <button className="control-button" onClick={() => { setSelected(null); setHint(null); setAutoFinishing(!autoFinishing) }} disabled={!canFinish && !autoFinishing}>{autoFinishing ? 'Stop finishing' : 'Auto finish'}</button>
                <button className="control-button" onClick={() => setShowHowTo(true)}>How to play</button>
              </div>
              <p className="solitaire-message" role="status">{message}</p>
              <p className="solitaire-shortcuts">Double-click a card to send it home · D to draw · Z to undo · Escape to cancel</p>
            </div>
          </div>
        </section>
        <aside className="sidebar">
          <Leaderboard key={submissionId} game="solitaire" mode={String(game.drawCount)} label={`Draw ${game.drawCount}`}
            result={won ? { value: seconds, submissionId } : undefined} />
          <div className="tip-card"><span className="tip-icon" aria-hidden="true">♠</span><span className="aside-kicker">A QUICK REMINDER</span><h3>Make room<br />for possibilities.</h3><p>Uncover face-down cards. Build down in alternating colors, and reserve empty columns for Kings.</p><button onClick={() => setShowHowTo(true)}>How to play <span aria-hidden="true">→</span></button></div>
          <GameList activeGame="solitaire" onSelectGame={onSelectGame} />
          <div className="tiny-note">Restart repeats the same deal. New deal shuffles a fresh deck. Play stays in this visit; nothing is saved.</div>
        </aside>
      </div>
      <div className="how-strip"><div><span className="how-number">01</span><strong>UNCOVER</strong><span>Reveal hidden cards</span></div><div><span className="how-number">02</span><strong>ARRANGE</strong><span>Alternate the colors</span></div><div><span className="how-number">03</span><strong>COMPLETE</strong><span>Ace through King</span></div></div>
      {showHowTo && <HowToPlay description="Classic Klondike: move all 52 cards to the four suit foundations, building from Ace to King."
        instructions={[
          { title: 'Build the columns', description: 'Place a card on a card one rank higher and of the opposite color. Move a whole face-up sequence by selecting or dragging its first card. Only a King or a sequence starting with a King can fill an empty column.' },
          { title: 'Draw from the stock', description: 'Click the face-down stock or press D to draw one or three cards. Only the top waste card is playable. Once the stock is empty, click it to recycle the waste. Recycling is unlimited.' },
          { title: 'Make your move', description: 'Click or tap a face-up card, then a destination column or foundation. On a computer you can also drag cards and sequences. Newly exposed cards turn face up automatically. Escape clears the selection.' },
          { title: 'Build the foundations', description: 'Foundations build in the same suit from Ace to King. Double-click an exposed card to send it to its foundation. You may move a top foundation card back to a column when that helps.' },
          { title: 'Try another approach', description: 'Undo or Z reverses the last action, including draws and automatic flips. Restart repeats the original deal. New deal and changing draw mode shuffle a fresh deck. Random deals are not guaranteed to be winnable.' },
          { title: 'Find your finish', description: 'Find a move highlights a legal option; it does not guarantee a winning strategy. Auto finish becomes available when stock and waste are empty and every column card is face up. It moves the remaining cards home one at a time.' },
        ]} onClose={() => setShowHowTo(false)} />}
      {won && <PuzzleResult description="Every suit is complete. A little patience paid off."
        time={formatTime(seconds)} secondaryStat={{ label: 'MOVES', value: moves }} detail={{ label: 'MODE', value: `Draw ${game.drawCount}` }}
        replayLabel="New deal →" onReplay={() => deal()} />}
    </main>
  )
}

function sameSource(first: Source, second: Source): boolean {
  if (first.type !== second.type) return false
  if (first.type === 'waste' || second.type === 'waste') return true
  if (first.pile !== second.pile) return false
  return first.type !== 'tableau' || second.type !== 'tableau' || first.card === second.card
}

function rankLabel(rank: number): string {
  return ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' } as Record<number, string>)[rank] ?? String(rank)
}

function cardName(card: Card): string {
  const rank = ({ 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' } as Record<number, string>)[card.rank] ?? String(card.rank)
  return `${rank} of ${card.suit}`
}

type PlayingCardProps = {
  card: Card
  selected: boolean
  disabled: boolean
  onClick: () => void
  onDoubleClick: () => void
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void
  onDragEnd: () => void
}

function PlayingCard({ card, selected, disabled, onClick, onDoubleClick, onDragStart, onDragEnd }: PlayingCardProps) {
  if (!card.faceUp) return <div className="solitaire-card solitaire-card-back" role="img" aria-label="Face-down card"><span aria-hidden="true">✳</span></div>
  return <button className={`solitaire-card${isRed(card) ? ' red' : ''}${selected ? ' selected' : ''}`} aria-label={cardName(card)} aria-pressed={selected}
    draggable={!disabled} disabled={disabled} onClick={onClick} onDoubleClick={onDoubleClick} onDragStart={onDragStart} onDragEnd={onDragEnd}>
    <span className="solitaire-card-corner" aria-hidden="true"><span>{rankLabel(card.rank)}</span><span>{SYMBOLS[card.suit]}</span></span>
    <span className="solitaire-card-suit" aria-hidden="true">{SYMBOLS[card.suit]}</span>
    <span className="solitaire-card-corner bottom" aria-hidden="true"><span>{rankLabel(card.rank)}</span><span>{SYMBOLS[card.suit]}</span></span>
  </button>
}
