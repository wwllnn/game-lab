import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SUITS, canAutoFinish, drawStock, foundationMove, isWon, movableCards,
  moveCards, newDeal, nextFoundationMove, suggestMove,
} from '../src/games/solitaire/rules.ts'
import { seededRandom } from './helpers/random.mjs'

const card = (suit, rank, faceUp = true) => ({ id: `${suit}-${rank}`, suit, rank, faceUp })
const emptyGame = () => ({ tableau: Array.from({ length: 7 }, () => []), foundations: Array.from({ length: 4 }, () => []), stock: [], waste: [], drawCount: 1 })
const allCards = game => [...game.tableau.flat(), ...game.foundations.flat(), ...game.stock, ...game.waste]

test('both draw modes deal 52 unique cards with seven exposed column tops', () => {
  for (const mode of [1, 3]) {
    const game = newDeal(mode, seededRandom('deal'))
    assert.deepEqual(game.tableau.map(pile => pile.length), [1, 2, 3, 4, 5, 6, 7])
    assert.equal(game.stock.length, 24)
    assert.equal(new Set(allCards(game).map(card => card.id)).size, 52)
    assert.equal(game.drawCount, mode)
    game.tableau.forEach(pile => {
      assert.ok(pile.at(-1).faceUp)
      assert.ok(pile.slice(0, -1).every(card => !card.faceUp))
    })
    assert.ok(game.stock.every(card => !card.faceUp))
    assert.deepEqual(newDeal(mode, seededRandom('deal')), game)
  }
})

test('draw one and three reveal cards in order and recycling preserves that order', () => {
  for (const mode of [1, 3]) {
    const original = newDeal(mode, seededRandom('stock'))
    const before = structuredClone(original)
    let game = drawStock(original)
    assert.equal(game.stock.length, 24 - mode)
    assert.deepEqual(game.waste.map(card => card.id), original.stock.slice(-mode).reverse().map(card => card.id))
    assert.ok(game.waste.every(card => card.faceUp))
    while (game.stock.length) game = drawStock(game)
    const recycled = drawStock(game)
    assert.deepEqual(recycled.stock, original.stock)
    assert.equal(recycled.waste.length, 0)
    assert.deepEqual(original, before)
  }
  const game = emptyGame()
  assert.equal(drawStock(game), game)
  game.drawCount = 3
  game.stock = [card('hearts', 1, false), card('clubs', 2, false)]
  assert.equal(drawStock(game).waste.length, 2)
})

test('legal sequences move together, expose a card, and preserve the input for Undo', () => {
  const game = emptyGame()
  game.tableau[0] = [card('hearts', 9, false), card('hearts', 6), card('clubs', 5), card('diamonds', 4)]
  game.tableau[1] = [card('spades', 7)]
  const before = structuredClone(game)
  const source = { type: 'tableau', pile: 0, card: 1 }
  assert.equal(movableCards(game, source).length, 3)
  const next = moveCards(game, source, { type: 'tableau', pile: 1 })
  assert.deepEqual(next.tableau[1].map(card => card.rank), [7, 6, 5, 4])
  assert.equal(next.tableau[0][0].faceUp, true)
  assert.deepEqual(game, before)
  assert.equal(movableCards(game, { type: 'tableau', pile: 0, card: 0 }).length, 0)
  assert.equal(moveCards(game, source, { type: 'tableau', pile: 0 }), game)
})

test('tableau rejects wrong ranks, same colors, non-Kings on empty spaces, and broken runs', () => {
  const game = emptyGame()
  game.waste = [card('hearts', 6)]
  game.tableau[0] = [card('diamonds', 7)]
  game.tableau[1] = [card('clubs', 8)]
  for (const pile of [0, 1, 2]) assert.equal(moveCards(game, { type: 'waste' }, { type: 'tableau', pile }), game)
  game.waste = [card('hearts', 13)]
  assert.equal(moveCards(game, { type: 'waste' }, { type: 'tableau', pile: 2 }).tableau[2][0].rank, 13)
  game.tableau[3] = [card('clubs', 6), card('spades', 5)]
  assert.deepEqual(movableCards(game, { type: 'tableau', pile: 3, card: 0 }), [])
})

test('foundations accept only the next rank of their suit and can release their top card', () => {
  let game = emptyGame()
  game.waste = [card('hearts', 2), card('hearts', 1)]
  const ace = foundationMove(game, { type: 'waste' })
  assert.deepEqual(ace.destination, { type: 'foundation', pile: 3 })
  assert.equal(moveCards(game, { type: 'waste' }, { type: 'foundation', pile: 0 }), game)
  game = moveCards(game, ace.source, ace.destination)
  assert.equal(game.waste.at(-1).rank, 2)
  game = moveCards(game, { type: 'waste' }, { type: 'foundation', pile: 3 })
  assert.deepEqual(game.foundations[3].map(card => card.rank), [1, 2])
  game.tableau[0] = [card('clubs', 3)]
  const back = moveCards(game, { type: 'foundation', pile: 3 }, { type: 'tableau', pile: 0 })
  assert.deepEqual(back.foundations[3].map(card => card.rank), [1])
  assert.deepEqual(back.tableau[0].map(card => card.rank), [3, 2])
  assert.equal(foundationMove(game, { type: 'foundation', pile: 3 }), null)
})

test('only the top waste card moves and a sequence cannot go to a foundation', () => {
  const game = emptyGame()
  game.waste = [card('clubs', 1), card('hearts', 7)]
  assert.deepEqual(movableCards(game, { type: 'waste' }), [card('hearts', 7)])
  assert.equal(foundationMove(game, { type: 'waste' }), null)
  game.tableau[0] = [card('clubs', 2), card('hearts', 1)]
  assert.equal(moveCards(game, { type: 'tableau', pile: 0, card: 0 }, { type: 'foundation', pile: 0 }), game)
})

test('automatic finish waits for revealed tableau and cleared stock and waste, then wins', () => {
  let game = emptyGame()
  game.foundations = SUITS.map(suit => Array.from({ length: 12 }, (_, rank) => card(suit, rank + 1)))
  game.tableau = [...SUITS.map(suit => [card(suit, 13)]), [], [], []]
  assert.equal(canAutoFinish(game), true)
  assert.equal(canAutoFinish({ ...game, stock: [card('clubs', 1, false)] }), false)
  assert.equal(canAutoFinish({ ...game, waste: [card('clubs', 1)] }), false)
  assert.equal(canAutoFinish({ ...game, tableau: [[card('clubs', 13, false)], ...game.tableau.slice(1)] }), false)
  let count = 0
  while (!isWon(game)) {
    const move = nextFoundationMove(game)
    assert.ok(move)
    game = moveCards(game, move.source, move.destination)
    count++
    assert.ok(count <= 4)
  }
  assert.equal(count, 4)
  assert.equal(canAutoFinish(game), false)
  assert.equal(nextFoundationMove(game), null)
})

test('suggestions find legal actions without moving whole King piles between empty columns', () => {
  const game = emptyGame()
  game.tableau[0] = [card('hearts', 13)]
  assert.equal(suggestMove(game), null)
  game.waste = [card('spades', 12)]
  const move = suggestMove(game)
  assert.ok(move)
  assert.notEqual(moveCards(game, move.source, move.destination), game)
})

test('long draw/move sequences never lose, duplicate, or mutate cards', () => {
  let game = newDeal(3, seededRandom('invariants'))
  const ids = allCards(game).map(card => card.id).sort()
  for (let turn = 0; turn < 150; turn++) {
    const before = structuredClone(game)
    const move = suggestMove(game)
    const next = turn % 5 && move ? moveCards(game, move.source, move.destination) : drawStock(game)
    assert.deepEqual(game, before)
    assert.deepEqual(allCards(next).map(card => card.id).sort(), ids)
    next.foundations.forEach((pile, index) => pile.forEach((card, rank) => {
      assert.equal(card.suit, SUITS[index])
      assert.equal(card.rank, rank + 1)
    }))
    game = next
  }
})
