# Color Link code walkthrough

For the complete source-by-source explanation, including each numbered line and
the shared components, hooks, and styles, read [LINE-BY-LINE.md](./LINE-BY-LINE.md).

Color Link connects matching numbered dots with colored wires. Every pair must
connect, every square must be used, and wires cannot overlap. The game accepts
any legal solution, rather than comparing the player against a stored answer.

## Data flow

```text
catalog.ts -> App.tsx -> Colorlink.tsx
                          |       |
                      puzzles.ts  rules.ts
                          |
                    Colorlink.css
```

`catalog.ts` supplies the navigation entry and the `GameName` union. `App.tsx`
renders the game for `?game=colorlink`. The component owns interaction and state;
the rules module works only with data, so its functions can be tested without a
browser. The stylesheet draws the board using the app's shared theme colors.

## puzzles.ts: describing boards

### Pair and Puzzle

`Pair` describes one matching pair:

- `id: number` is the pair's identifier, also printed on both dots.
- `color: string` is its CSS color.
- `endpoint: [number, number]` is a tuple containing exactly two cell indexes.

`Puzzle` groups pairs under a numeric `id` and a square board `size`. A puzzle ID
identifies a board; a pair ID identifies a wire within a board. Different puzzles
can reuse pair IDs.

The board is a flat list: `row * size + column` converts coordinates to an index.
`Math.floor(cell / size)` recovers the row; `cell % size` recovers the column.
All of these values start at zero. Labels shown to the player add one.

`SIZES` contains 5, 7, and 9. `as const` preserves those exact values, and `Size`
derives the TypeScript union `5 | 7 | 9`. `COLORS` provides seven wire colors,
enough for the largest board's seven pairs.

### Fixed layouts and solutionFor(size, variant)

`layouts.ts` stores fixed answer routes for every board size. It references the ten
5x5 boards in `smallBoards.ts` and contains two 7x7 and two 9x9 boards directly.
There is no runtime puzzle generation or rotation. `solutionFor` simply copies
the chosen board?s wire arrays so tests and callers cannot mutate catalog data.
To add a level, append another complete answer to the relevant size in `layouts.ts`.

### PUZZLES and nextPuzzle

`PUZZLES` creates ten 5x5 boards and two boards each for 7x7 and 9x9. `flatMap` combines those board lists
into one array. Each puzzle ID is `size * 10 + variant`, for example 50 or 51.
Each solution path becomes a pair whose endpoints are its first and last cells.
The intermediate solution cells are not part of the playable `Puzzle` object.

`nextPuzzle` filters that catalog by size and selects the entry after the current
ID. The modulo operator wraps back to the beginning. When no current ID matches,
`findIndex` returns -1, so the first entry is selected.

These are fourteen starter boards: ten fixed 5x5 layouts and four fixed larger layouts. They are not
an unlimited puzzle generator, and uniqueness is not promised. More varied
handcrafted boards can be added later without changing the drawing rules.

## rules.ts: legal moves and winning

### Paths

`Record<number, number[]>` maps each pair ID to its ordered cell indexes. For
example, `{ 1: [0, 1, 6] }` means wire 1 visits those cells in that order. Missing
keys mean a wire has not been drawn. JavaScript stores numeric object keys as
strings internally, which explains `Number(id)` when reading `Object.entries`.

### startPath

Starting on a dot resets that pair to the selected endpoint. Starting on a wire
finds its owner and keeps the path through the selected cell: the tip preserves
the full route; a middle cell removes the remainder. Empty squares return null.
The helper returns the active pair ID and an immutable paths snapshot, leaving
the previous state available for Undo and cancellation.

### areAdjacent

This calculates the sum of row distance and column distance, also called
Manhattan distance. A sum of one means one horizontal or vertical step. Merely
checking index differences would incorrectly allow the end of one row to join
the start of the next row.

### isConnected

A path is connected when it has at least two cells and its first and last cells
match the pair's endpoints, in either direction. Its default empty array handles
wires that do not yet exist. This function checks endpoints only; full validation
is the responsibility of `isSolved`.

### extendPath

This function takes the puzzle, current paths, active pair ID, and proposed cell.
It returns the original paths object if the move is invalid, or a new object if
the move changes the drawing. The checks run in this order:

1. Require a known pair, an existing path, and an integer cell inside the board.
2. If the cell is already on this wire, truncate back to it. Selecting the current
   tail changes nothing. Truncation runs before the completed-wire check so the
   player can backtrack even after reaching the matching dot.
3. Otherwise reject extending a completed wire or taking a nonadjacent step.
4. Reject another pair's endpoint.
5. Reject a square occupied by any other wire.
6. Append the new cell to a copy of this wire and return a copy of the paths map.

The spread operator (`...`) and `slice` create copies. They preserve earlier
states for Undo and cancellation. Object identity (`next === previous`) gives the
component a cheap way to tell whether a move was rejected.

### isSolved

For every required pair, this checks endpoint connection and walks every path.
Each cell must be an in-bounds integer, adjacent to its predecessor, and absent
from the global `occupied` set. This catches repeated cells within one wire and
overlap between wires. Finally, `occupied.size` must equal `size * size`.

It validates the drawn result independently of the supplied starter solution.

## Colorlink.tsx: React state and interaction

The imports bring in React hooks and event types, shared components, the timer,
formatting helper, navigation type, puzzle data, rules, and stylesheet. Imports
marked `type` exist only for TypeScript checking and disappear from runtime code.

### State

- `puzzle`: the active board, initially the first 5 by 5 puzzle.
- `paths`: the wires currently visible on screen.
- `history`: complete snapshots from before each drawing, used by Undo.
- `seconds`: elapsed active play time.
- `selected`: the cell with keyboard focus.
- `drawing`: whether a mouse, touch, or keyboard drawing is in progress.
- `showHelp`: whether the instructions dialog is open.
- `completed`: a set of puzzle IDs solved during this visit, used for level checkmarks.
- `message`: feedback announced through a live status paragraph.

`board` references the board DOM element. `buttons` references individual cell
buttons so keyboard navigation can focus them. `currentPaths` holds the latest
paths immediately, without waiting for React to render. `stroke` describes the
active drawing: its pair ID, its original paths snapshot, and its pointer ID.
A null pointer ID means a keyboard drawing. A null stroke means no drawing.

Refs survive renders without triggering renders themselves. State triggers the
render; refs support event handling and DOM access.

### Derived values and timing

`won` calls `isSolved` after the current drawing is saved. The final move saves
automatically when it solves the board, opening the shared win dialog without
requiring another Enter press or pointer release. `connected`
counts connected pairs. `filled` counts distinct occupied squares. These are
calculated from state instead of stored separately, so they cannot drift apart.

`useGameClock` runs after drawing starts and pauses on a win or while help is open.
The shared hook also excludes time while the browser tab is hidden. Its callback
adds elapsed seconds; `formatTime` converts the count into the shared display.

### updatePaths, begin, extend, and finish

`updatePaths` updates both the immediate ref and the rendered state.

`begin` uses `startPath` to start at a dot or resume an existing wire. It saves
any existing drawing and records the original paths before applying the resumed
or trimmed route. Starting at a dot redraws that entire pair. Starting on a
wire keeps its prefix through that square. Pointer and keyboard input share
this behavior; Undo and cancellation restore the snapshot from before resuming.

`extend` sends the proposed cell to `extendPath` and updates the display only when
the rules return a different object. If that move solves the board, it calls
`finish` immediately to save the wire and trigger the win screen.

`finish` clears the active stroke. On cancel, it restores the original snapshot.
Otherwise it adds that snapshot to history. It releases pointer capture if this
was a pointer gesture and updates the feedback message. Clearing the stroke
before releasing capture prevents the resulting capture-loss event from
cancelling a drawing that was already saved.

### start and undo

`start` cancels an active gesture, optionally selects the next puzzle (or the
specific `chosen` puzzle supplied by a level button), and clears
paths, history, time, and selected cell. With `reset = true`, it retains the
current puzzle. Selecting a size uses the same function to start that size.

`undo` restores the latest snapshot and removes it from history. It is disabled
during a drawing and after a win. Undo does not rewind elapsed time.

### Pointer events

`pointerDown` accepts the primary pointer button, focuses the selected cell, and
starts or resumes a wire if the cell is a dot or an existing wire. Pointer capture keeps move/up events coming
to the board even when the pointer leaves the starting button.

`pointerMove` converts the pointer position inside the board's bounding rectangle
to a row and column. Out-of-board positions are ignored. It fills intermediate
cells when a fast straight drag skips event samples, checking every step. If the
sample is diagonal from the current tail, it waits for a straight sample instead
of guessing which corner the player intended. A blocked step stops extension.

Pointer up saves the wire. Pointer cancellation or unexpected capture loss
restores the drawing's original snapshot. Events from another pointer are ignored.

### Keyboard events

`keyDown` handles arrows and Escape. Arrows move focus within board boundaries
and extend the wire when a keyboard drawing is active. Escape cancels the drawing.
Modified shortcuts and keyboard input during a pointer gesture are ignored.

Native button activation handles Enter and Space. `onClick` checks `detail === 0`
so keyboard or assistive activation calls `activate`, while ordinary pointer
clicks do not start a duplicate drawing. `activate` begins or resumes at the selected dot or wire,
or saves an existing drawing.

Only the selected cell has `tabIndex = 0`; the rest have -1. This makes the board
one Tab stop while arrows navigate its cells. Every cell has a spoken row,
column, and dot/wire identity. Numbers on dots provide a cue beyond color.

### JSX: rendering the screen

The introductory section, two-column layout, card, stats, sidebar, and bottom
instruction strip reuse existing app classes. Size buttons set `aria-pressed`.
`GameStatus` shows ready, playing, or complete. The filled percentage divides
occupied cells by total cells and rounds for display.

The board maps every cell index to a button. It finds any endpoint and wire owner
to create its label. Endpoint spans draw the numbered dots in their pair color.

The SVG overlay uses board units: a 5 by 5 board has `viewBox="0 0 5 5"`.
Each path becomes a `polyline`; cell centers are `(column + 0.5, row + 0.5)`.
The browser scales that coordinate system to the rendered board, keeping lines
aligned on different screen sizes. The overlay ignores pointer events.

The action row provides Undo and Reset. The status paragraph announces feedback,
including the case where all pairs connect but empty squares still remain.
`GameList` displays navigation with Color Link active. Help finishes the current
stroke and opens the shared `HowToPlay` dialog. A completed board mounts the
shared `PuzzleResult` celebration; Replay advances to the next starter puzzle.
The shared result component requires a hints count, so this game supplies zero.

Progress is kept in component memory. Reloading or switching games starts fresh;
there is no localStorage or progress.ts entry for this game.

The level picker inside the game card, directly to the right of the grid, lists all fourteen puzzles, grouped by board size. `level`
is the active puzzle's catalog position plus one, giving players level numbers
1 through 14 without changing the underlying puzzle IDs. The current button uses
`aria-current="step"` and a highlighted background. Solved levels show checkmarks;
the final legal move adds the puzzle ID to `completed`. Choosing another level
starts it with an empty board, while Reset keeps the current level. On narrow cards, the level picker stacks below the grid within the same card.

## Colorlink.css: presentation

- `.colorlink-play` adds spacing inside the shared card.
- `.colorlink-board` makes a square CSS grid with `--link-size` columns. It caps
  the width at 500 pixels and uses shared theme tokens for background and border.
  `touch-action: none` allows drawing without scrolling the board; `user-select`
  prevents accidental text selection.
- `.colorlink-cell` centers its contents, removes default button styling, and
  draws grid lines using an inset shadow. Hover and keyboard focus stay visible.
- `.colorlink-dot` makes a numbered circle. Its z-index places dots above wires.
  A surface-colored ring separates the dot from its connecting line. `clamp`
  keeps the number readable across board sizes.
- `.colorlink-wires` stretches the SVG over the board. Polylines use rounded
  ends and joins and have no fill. Their stroke width is in SVG board units.
- `.colorlink-actions` lays out buttons; disabled buttons are dimmed.
- `.colorlink-message` and `.colorlink-note` style feedback and control hints.
- The media query reduces padding and allows header controls to wrap on screens
  narrower than 620 pixels. Shared CSS variables supply light and dark themes.

## Integration and tests

The new catalog entry uses ID/query `colorlink`, label `Color Link`, and number
`06`. `GameName` automatically gains the new ID because it is derived from the
catalog. `GameList` automatically gains the new button for the same reason.
`App.tsx` imports the component and renders it for the active ID, passing the
existing navigation callback.

`tests/colorlink.test.mjs` uses Node's test runner and strict assertions. It checks
adjacency and row boundaries; immutable drawing and reverse connections;
backtracking; blocked cells and foreign dots; full-board win requirements;
puzzle cycling; and solving all fourteen starter boards through legal moves. The
existing navigation test also checks that the new catalog route round-trips.

Run `npm test`, `npm run lint`, and `npm run build` for validation. To play, run
`npm run dev` and open the printed local URL with `?game=colorlink` appended.
