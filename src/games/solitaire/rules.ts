export const SUITS = ['clubs', 'diamonds', 'spades', 'hearts'] as const
export type Suit = typeof SUITS[number]
export type DrawCount = 1 | 3
export type Card = { id: string; suit: Suit; rank: number; faceUp: boolean }
export type Game = {
  tableau: Card[][]
  foundations: Card[][]
  stock: Card[]
  waste: Card[]
  drawCount: DrawCount
}
export type Source =
  | { type: 'tableau'; pile: number; card: number }
  | { type: 'waste' }
  | { type: 'foundation'; pile: number }
export type Destination = { type: 'tableau' | 'foundation'; pile: number }
export type SuggestedMove = { source: Source; destination: Destination }

// Deal 28 cards into seven columns; the remaining 24 become the stock.
export function newDeal(drawCount: DrawCount = 1, random: () => number = Math.random): Game {
  const deck: Card[] = []
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ id: `${suit}-${rank}`, suit, rank, faceUp: false })
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1)) 
    const temporary = deck[i]
    deck[i] = deck[j]
    deck[j] = temporary
  }
  const tableau: Card[][] = []
  for (let pile = 0; pile < 7; pile++) {
    const cards = deck.splice(0, pile + 1)
    cards[cards.length - 1] = { ...cards[cards.length - 1], faceUp: true }
    tableau.push(cards)
  }
  return { tableau, foundations: SUITS.map(() => []), stock: deck, waste: [], drawCount }
}

export function isRed(card: Card): boolean {
  return card.suit === 'hearts' || card.suit === 'diamonds'
}

// Draw from the end of stock. Recycling reverses waste to preserve the deal order.
export function drawStock(game: Game): Game {
  if (!game.stock.length) {
    if (!game.waste.length) return game
    return { ...game, stock: [...game.waste].reverse().map(card => ({ ...card, faceUp: false })), waste: [] }
  }
  const count = Math.min(game.drawCount, game.stock.length)
  const cards = game.stock.slice(-count).reverse().map(card => ({ ...card, faceUp: true }))
  return { ...game, stock: game.stock.slice(0, -count), waste: [...game.waste, ...cards] }
}

// Only exposed cards and valid descending, alternating-color runs can be moved.
export function movableCards(game: Game, source: Source): Card[] {
  if (source.type === 'waste') return game.waste.slice(-1)
  if (source.type === 'foundation') return game.foundations[source.pile]?.slice(-1) ?? []
  const pile = game.tableau[source.pile]
  if (!pile || source.card < 0 || source.card >= pile.length) return []
  const cards = pile.slice(source.card)
  const valid = cards.every((card, index) => card.faceUp && (
    index === 0 || (cards[index - 1].rank === card.rank + 1 && isRed(cards[index - 1]) !== isRed(card))
  ))
  return valid ? cards : []
}

// Illegal moves return the same object, so the UI never records them as turns.
export function moveCards(game: Game, source: Source, destination: Destination): Game {
  if (source.type !== 'waste' && source.type === destination.type && source.pile === destination.pile) return game
  const cards = movableCards(game, source)
  if (!cards.length) return game
  const pile = destination.type === 'tableau' ? game.tableau[destination.pile] : game.foundations[destination.pile]
  if (!pile) return game
  const first = cards[0]
  const top = pile.at(-1)

  if (destination.type === 'foundation') {
    if (cards.length !== 1 || first.suit !== SUITS[destination.pile] || first.rank !== pile.length + 1) return game
  } else if (top ? !top.faceUp || top.rank !== first.rank + 1 || isRed(top) === isRed(first) : first.rank !== 13) {
    return game
  }

  const tableau = game.tableau.map(column => [...column])
  const foundations = game.foundations.map(foundation => [...foundation])
  let waste = game.waste
  if (source.type === 'waste') waste = game.waste.slice(0, -1)
  else if (source.type === 'foundation') foundations[source.pile].pop()
  else {
    tableau[source.pile] = tableau[source.pile].slice(0, source.card)
    const exposed = tableau[source.pile].at(-1)
    if (exposed && !exposed.faceUp) {
      tableau[source.pile][tableau[source.pile].length - 1] = { ...exposed, faceUp: true }
    }
  }
  if (destination.type === 'foundation') foundations[destination.pile].push(...cards)
  else tableau[destination.pile].push(...cards)
  return { ...game, tableau, foundations, waste }
}

export function isWon(game: Game): boolean {
  return game.foundations.every(pile => pile.length === 13)
}

// Explicit double-clicks may send any exposed eligible card to its suit's foundation.
export function foundationMove(game: Game, source: Source): SuggestedMove | null {
  const cards = movableCards(game, source)
  if (cards.length !== 1 || source.type === 'foundation') return null
  const destination: Destination = { type: 'foundation', pile: SUITS.indexOf(cards[0].suit) }
  return moveCards(game, source, destination) === game ? null : { source, destination }
}

// Finish automatically only after stock is cleared and every tableau card is revealed.
export function canAutoFinish(game: Game): boolean {
  return !isWon(game) && !game.stock.length && !game.waste.length && game.tableau.every(pile => pile.every(card => card.faceUp))
}

export function nextFoundationMove(game: Game): SuggestedMove | null {
  const wasteMove = foundationMove(game, { type: 'waste' })
  if (wasteMove) return wasteMove
  for (let pile = 0; pile < game.tableau.length; pile++) {
    const move = foundationMove(game, { type: 'tableau', pile, card: game.tableau[pile].length - 1 })
    if (move) return move
  }
  return null
}

// Find a useful legal action; do not suggest moving a whole King column into an empty column.
export function suggestMove(game: Game): SuggestedMove | null {
  const foundation = nextFoundationMove(game)
  if (foundation) return foundation
  const sources: Source[] = [{ type: 'waste' }]
  game.tableau.forEach((pile, index) => pile.forEach((card, cardIndex) => {
    if (card.faceUp) sources.push({ type: 'tableau', pile: index, card: cardIndex })
  }))
  for (const source of sources) {
    for (let pile = 0; pile < game.tableau.length; pile++) {
      if (source.type === 'tableau' && source.card === 0 && !game.tableau[pile].length) continue
      const destination: Destination = { type: 'tableau', pile }
      if (moveCards(game, source, destination) !== game) return { source, destination }
    }
  }
  return null
}
