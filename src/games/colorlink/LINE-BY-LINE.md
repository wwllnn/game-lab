# Color Link: every local runtime line explained

This is a snapshot of the current source. Each table row quotes one source line,
preserves its source line number, and explains its role. Blank lines and closing
syntax are included. The game-specific files come first, followed by every
direct shared component/hook and the shared styles those components use. App
startup and navigation integration are explained separately below; implementations
of the other games and third-party React/Vite internals are outside this game walkthrough.

## Read this first: the three kinds of data

1. **Puzzle** is fixed input: board size, pair IDs, colors, and endpoint positions.
2. **Paths** is the player's editable answer: each pair ID maps to an ordered list of visited squares.
3. **Stroke** is one ongoing edit: active pair, pre-edit snapshot, and pointer ID (null for keyboard).

For a 5×5 board the flat index diagram is:

```text
    0   1   2   3   4
    5   6   7   8   9
   10  11  12  13  14
   15  16  17  18  19
   20  21  22  23  24
```

Cell 13 is row 2, column 3 internally (the third row and fourth column to a person).
Index = row * size + column. Row = floor(index / size). Column = index % size.
A wire such as [0, 1, 6, 7] is a right/down/right route, not four unrelated filled cells.

## JavaScript, TypeScript, and React syntax used here

- **Type annotations** such as : number, : Paths, and generic arguments such as useState<Paths> help the compiler. They do not validate incoming data at runtime.
- **number[]** is a list of numbers; **number[][]** is a list of routes; **number[][][]** is a list of boards containing routes containing cell indexes.
- **Record<number, number[]>** describes the map from numeric pair IDs to ordered route arrays. JavaScript object property names are still strings internally.
- **A tuple** such as [number, number] requires exactly two entries, unlike number[].
- **Destructuring** such as { size } extracts a property. Array destructuring receives state value and setter from useState.
- **Spread** such as { ...paths } or [...path, cell] creates a shallow copy. Unchanged wire arrays are shared safely because all edits copy the wire they change.
- **Optional chaining ?.** stops property/method access on null or undefined. It does not swallow arbitrary exceptions.
- **Nullish coalescing ??** supplies a fallback only for null/undefined, not for zero or an empty array.
- **Ternary condition ? a : b** chooses one value. **&&** also conditionally includes JSX; **||** supplies alternatives in boolean checks.
- **Arrow functions** capture values such as a particular cell ID; passing a function to onClick delays work until the event.
- **Object reference equality ===/!==** compares identity, not contents. The move helpers deliberately return the old object for rejected/no-op moves.
- **State setters schedule a render**. Ref assignments update immediately but do not render. This is why currentPaths and paths are both maintained by updatePaths.
- **Functional setters** receive the latest queued value, preventing lost history entries, seconds, or completion IDs when updates are batched.
- **JSX expressions** use braces to insert JavaScript into markup; className maps to HTML's class; key helps React reconcile repeated siblings and is not an ordinary DOM attribute.
- **Hooks** are called unconditionally at component top level so React can associate each hook's data with the same component instance on every render.

## One complete interaction

1. Press a dot. pointerDown calls begin, which uses startPath and snapshots the old paths.
2. Move right. pointerMove converts pixels to a cell; extendPath checks it and returns a copied route.
3. updatePaths writes the ref immediately and schedules a render; SVG points are rebuilt from paths.
4. Release. finish adds the pre-gesture snapshot to history and clears the active stroke.
5. Press the wire tip. startPath returns the existing route unchanged; drawing continues from there.
6. Press its middle instead. startPath keeps the prefix through that square. finish can still restore the complete old route on cancellation or Undo.
7. On a solving move, extend validates the candidate result, records completion, and calls finish immediately.
8. The next render has won true and mounts PuzzleResult. Its delay effect opens the native modal, focuses Replay, and displays fireworks.

## What the current implementation guarantees and what it does not

Every catalog board has a verified legal full-board answer. The game accepts any
legal full-board answer; it does not compare against the supplied answer and
does not prove each puzzle has only one solution. Ten 5×5 layouts are distinct
even under rotation, reflection, and color relabeling. All board sizes use fixed answer layouts. Progress and completion live in memory and reset when
the component unmounts or the page reloads. The timer excludes hidden-tab/help
time but discards fractional remainders. A diagonal pointer sample is ignored,
not converted into an invented turn. Keyboard arrows move selection even when
the corresponding wire extension is blocked; Escape restores the pre-gesture paths.

The square-cell fix is explicit equal row tracks plus equal columns and a square
board. min-height: 0 prevents cell contents from overriding those row dimensions.
The centered board layout uses equal left/right tracks, leaving the left empty
and placing the level panel on the right. At a play-container width of 700px or
less, the level panel moves below the still-centered board.


## src/games/colorlink/puzzles.ts

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>import { SOLUTIONS } from './layouts.ts'</code> | Imports the fixed layouts for every supported size. |
| 2 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 3 | <code>export type Pair = {</code> | Begins the TypeScript shape of one matching pair. |
| 4 | <code>  id: number</code> | Numeric ID identifies this board independently of its displayed level position. |
| 5 | <code>  color: string</code> | Stores the CSS color used by dot backgrounds and SVG strokes. |
| 6 | <code>  endpoint: [number, number]</code> | A tuple guarantees exactly two numeric endpoints, rather than an arbitrary-length array. |
| 7 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 8 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 9 | <code>export type Puzzle = {</code> | Begins the shape of a playable puzzle. |
| 10 | <code>  id: number</code> | Numeric ID identifies this board independently of its displayed level position. |
| 11 | <code>  size: number</code> | Number of rows and columns; total cells are size squared. |
| 12 | <code>  pairs: Pair[]</code> | Lists the required pairs. The playable object contains endpoints, not the intervening answer routes. |
| 13 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 14 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 15 | <code>export const SIZES = [5, 7, 9] as const</code> | Exports supported sizes as a readonly literal tuple. as const prevents widening each element to a general number type. |
| 16 | <code>export type Size = typeof SIZES[number]</code> | Extracts the element type to produce the union 5 or 7 or 9. The current component does not need to import this alias. |
| 17 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 18 | <code>const COLORS = ['#dc443b', '#237bd1', '#24946a', '#ad65d5', '#d78a18', '#c8498a', '#169ba5']</code> | Seven CSS hex colors cover the largest board's seven pairs. |
| 19 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 20 | <code>/** Copy a fixed answer so callers cannot modify the catalog's routes. */</code> | Documents that callers receive copies rather than mutable catalog routes. |
| 21 | <code>export function solutionFor(size: number, variant: number): number[][] {</code> | Returns the reference routes for one size and zero-based variant. |
| 22 | <code>  return SOLUTIONS[size][variant].map(path =&gt; [...path])</code> | Selects the fixed board and copies each wire array. No generation or rotation occurs. |
| 23 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 24 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 25 | <code>export const PUZZLES: Puzzle[] = SIZES.flatMap(size =&gt; SOLUTIONS[size].map((solution, variant) =&gt; ({</code> | Maps the actual fixed layouts into playable puzzles. Adding a layout automatically adds a level. |
| 26 | <code>  id: size * 10 + variant,</code> | Generates IDs 50–59, 70–71, and 90–91. They are stable IDs, not displayed level numbers. |
| 27 | <code>  size,</code> | Uses shorthand to store the current size variable as the size property. |
| 28 | <code>  pairs: solution.map((path, i) =&gt; ({</code> | Uses each fixed route to create a pair; no answer-generation function is called. |
| 29 | <code>    id: i + 1,</code> | Gives pairs one-based IDs so dot labels begin at one. |
| 30 | <code>    color: COLORS[i],</code> | Selects a wire color by its zero-based position. |
| 31 | <code>    endpoint: [path[0], path[path.length - 1]] as [number, number],</code> | Keeps only route endpoints in the playable puzzle and asserts the two-element tuple type. This assertion does not validate data at runtime; tests do that. |
| 32 | <code>  })),</code> | Closes the pair object callback and its map call. |
| 33 | <code>})))</code> | Closes the puzzle object callback, Array.from call, and flatMap call. |
| 34 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 35 | <code>export function nextPuzzle(size: number, currentId?: number): Puzzle {</code> | Exports the current-size cycling helper with an optional current ID. |
| 36 | <code>  const choices = PUZZLES.filter(puzzle =&gt; puzzle.size === size)</code> | Narrows the catalog to the requested board size. |
| 37 | <code>  const current = choices.findIndex(puzzle =&gt; puzzle.id === currentId)</code> | Finds the current puzzle's index; no matching ID returns -1. |
| 38 | <code>  return choices[(current + 1) % choices.length]</code> | Advances and wraps using remainder. If current was -1, the next index is zero. The implementation assumes a supported size with at least one choice. |
| 39 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |

## src/games/colorlink/layouts.ts

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>import { SMALL_SOLUTIONS } from './smallBoards.ts'</code> | Imports the ten existing fixed 5x5 answers. |
| 2 | <code> </code> | Blank line separates declarations. |
| 3 | <code>/** Fixed answer routes for each board size. Gameplay uses only their endpoints. */</code> | Documents that gameplay displays only the endpoints of these fixed routes. |
| 4 | <code>export const SOLUTIONS: Record&lt;number, number[][][]&gt; = {</code> | Maps each numeric board size to a list of boards; each board is a list of wire routes. |
| 5 | <code>  5: SMALL_SOLUTIONS,</code> | Uses the ten fixed small-board layouts for size five. |
| 6 | <code>  7: [</code> | Begins the fixed layouts for this board size. |
| 7 | <code>    [</code> | Begins one complete fixed answer board. |
| 8 | <code>      [16, 15, 8, 9, 10, 17, 24, 23, 22],</code> | An ordered wire route of 9 cells, from 16 to 22. Only its endpoints are exposed in the playable puzzle. |
| 9 | <code>      [21, 14, 7, 0, 1, 2, 3, 4],</code> | An ordered wire route of 8 cells, from 21 to 4. Only its endpoints are exposed in the playable puzzle. |
| 10 | <code>      [5, 6, 13, 20, 19, 12, 11, 18, 25, 32, 31, 30, 37, 36],</code> | An ordered wire route of 14 cells, from 5 to 36. Only its endpoints are exposed in the playable puzzle. |
| 11 | <code>      [29, 28, 35, 42],</code> | An ordered wire route of 4 cells, from 29 to 42. Only its endpoints are exposed in the playable puzzle. |
| 12 | <code>      [43, 44, 45, 46, 47, 48, 41, 34, 27, 26, 33, 40, 39, 38],</code> | An ordered wire route of 14 cells, from 43 to 38. Only its endpoints are exposed in the playable puzzle. |
| 13 | <code>    ],</code> | Closes the current board, size group, or layout object. |
| 14 | <code>    [</code> | Begins one complete fixed answer board. |
| 15 | <code>      [46, 39, 40, 47, 48, 41, 34, 27, 26, 33, 32, 25],</code> | An ordered wire route of 12 cells, from 46 to 25. Only its endpoints are exposed in the playable puzzle. |
| 16 | <code>      [24, 17, 16, 23, 22, 29, 30, 31, 38, 45, 44, 37, 36],</code> | An ordered wire route of 13 cells, from 24 to 36. Only its endpoints are exposed in the playable puzzle. |
| 17 | <code>      [43, 42, 35, 28, 21, 14, 15],</code> | An ordered wire route of 7 cells, from 43 to 15. Only its endpoints are exposed in the playable puzzle. |
| 18 | <code>      [8, 7, 0, 1, 2, 9, 10],</code> | An ordered wire route of 7 cells, from 8 to 10. Only its endpoints are exposed in the playable puzzle. |
| 19 | <code>      [3, 4, 5, 12, 11, 18, 19, 20, 13, 6],</code> | An ordered wire route of 10 cells, from 3 to 6. Only its endpoints are exposed in the playable puzzle. |
| 20 | <code>    ],</code> | Closes the current board, size group, or layout object. |
| 21 | <code>  ],</code> | Closes the current board, size group, or layout object. |
| 22 | <code>  9: [</code> | Begins the fixed layouts for this board size. |
| 23 | <code>    [</code> | Begins one complete fixed answer board. |
| 24 | <code>      [66, 57, 56, 65, 64],</code> | An ordered wire route of 5 cells, from 66 to 64. Only its endpoints are exposed in the playable puzzle. |
| 25 | <code>      [55, 46, 37, 38, 47, 48],</code> | An ordered wire route of 6 cells, from 55 to 48. Only its endpoints are exposed in the playable puzzle. |
| 26 | <code>      [49, 50, 41, 42, 51, 52, 53, 62, 71, 80, 79, 70, 61],</code> | An ordered wire route of 13 cells, from 49 to 61. Only its endpoints are exposed in the playable puzzle. |
| 27 | <code>      [60, 69, 78, 77, 68, 59, 58],</code> | An ordered wire route of 7 cells, from 60 to 58. Only its endpoints are exposed in the playable puzzle. |
| 28 | <code>      [67, 76, 75, 74, 73, 72, 63, 54, 45, 36, 27],</code> | An ordered wire route of 11 cells, from 67 to 27. Only its endpoints are exposed in the playable puzzle. |
| 29 | <code>      [18, 9, 0, 1],</code> | An ordered wire route of 4 cells, from 18 to 1. Only its endpoints are exposed in the playable puzzle. |
| 30 | <code>      [10, 19, 20, 21, 12, 11, 2, 3, 4, 5, 6, 7, 8, 17, 16, 25, 26, 35, 44, 43, 34, 33, 24, 15, 14, 13, 22, 23, 32, 31, 40, 39, 30, 29, 28],</code> | An ordered wire route of 35 cells, from 10 to 28. Only its endpoints are exposed in the playable puzzle. |
| 31 | <code>    ],</code> | Closes the current board, size group, or layout object. |
| 32 | <code>    [</code> | Begins one complete fixed answer board. |
| 33 | <code>      [60, 61, 52, 43, 34, 25],</code> | An ordered wire route of 6 cells, from 60 to 25. Only its endpoints are exposed in the playable puzzle. |
| 34 | <code>      [24, 33, 42, 51, 50, 41, 32, 23, 14, 13, 4],</code> | An ordered wire route of 11 cells, from 24 to 4. Only its endpoints are exposed in the playable puzzle. |
| 35 | <code>      [5, 6, 15, 16, 7, 8, 17, 26],</code> | An ordered wire route of 8 cells, from 5 to 26. Only its endpoints are exposed in the playable puzzle. |
| 36 | <code>      [35, 44, 53, 62, 71, 80, 79, 70, 69],</code> | An ordered wire route of 9 cells, from 35 to 69. Only its endpoints are exposed in the playable puzzle. |
| 37 | <code>      [78, 77, 76, 75, 74, 65, 64, 73, 72, 63, 54, 55, 46, 45, 36],</code> | An ordered wire route of 15 cells, from 78 to 36. Only its endpoints are exposed in the playable puzzle. |
| 38 | <code>      [27, 18, 9, 0, 1, 10, 19, 28, 37, 38, 39, 48, 47, 56],</code> | An ordered wire route of 14 cells, from 27 to 56. Only its endpoints are exposed in the playable puzzle. |
| 39 | <code>      [57, 66, 67, 68, 59, 58, 49, 40, 31, 30, 29, 20, 11, 2, 3, 12, 21, 22],</code> | An ordered wire route of 18 cells, from 57 to 22. Only its endpoints are exposed in the playable puzzle. |
| 40 | <code>    ],</code> | Closes the current board, size group, or layout object. |
| 41 | <code>  ],</code> | Closes the current board, size group, or layout object. |
| 42 | <code>}</code> | Closes the current board, size group, or layout object. |

## src/games/colorlink/smallBoards.ts

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>/** Full solution routes for ten different 5×5 layouts. Only endpoints are shown in play. */</code> | Documents that these are complete answer routes; gameplay extracts endpoints rather than displaying all cells. |
| 2 | <code>export const SMALL_SOLUTIONS: number[][][] = [</code> | Exports a three-dimensional numeric array: board, then wire, then ordered cell index. |
| 3 | <code>  [</code> | Begins the full reference answer for 5×5 level 1. |
| 4 | <code>    [12, 13, 8, 7, 2, 3, 4, 9, 14, 19, 24],</code> | Level 1, wire 1: 11 squares and 5 turns, starting at index 12 (row, column) (3, 3) and ending at index 24 (5, 5). Consecutive entries are the actual route; only the first/last become dots. |
| 5 | <code>    [23, 18, 17, 16, 11, 6, 1, 0, 5, 10, 15],</code> | Level 1, wire 2: 11 squares and 4 turns, starting at index 23 (row, column) (5, 4) and ending at index 15 (4, 1). Consecutive entries are the actual route; only the first/last become dots. |
| 6 | <code>    [20, 21, 22],</code> | Level 1, wire 3: 3 squares and 0 turns, starting at index 20 (row, column) (5, 1) and ending at index 22 (5, 3). Consecutive entries are the actual route; only the first/last become dots. |
| 7 | <code>  ],</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 8 | <code>  [</code> | Begins the full reference answer for 5×5 level 2. |
| 9 | <code>    [8, 13, 12, 7, 2, 3, 4, 9, 14, 19, 24, 23, 18, 17],</code> | Level 2, wire 1: 14 squares and 7 turns, starting at index 8 (row, column) (2, 4) and ending at index 17 (4, 3). Consecutive entries are the actual route; only the first/last become dots. |
| 10 | <code>    [22, 21, 20, 15, 10],</code> | Level 2, wire 2: 5 squares and 1 turns, starting at index 22 (row, column) (5, 3) and ending at index 10 (3, 1). Consecutive entries are the actual route; only the first/last become dots. |
| 11 | <code>    [5, 0, 1],</code> | Level 2, wire 3: 3 squares and 1 turns, starting at index 5 (row, column) (2, 1) and ending at index 1 (1, 2). Consecutive entries are the actual route; only the first/last become dots. |
| 12 | <code>    [6, 11, 16],</code> | Level 2, wire 4: 3 squares and 0 turns, starting at index 6 (row, column) (2, 2) and ending at index 16 (4, 2). Consecutive entries are the actual route; only the first/last become dots. |
| 13 | <code>  ],</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 14 | <code>  [</code> | Begins the full reference answer for 5×5 level 3. |
| 15 | <code>    [18, 19, 24, 23, 22, 17, 12, 13, 14, 9, 8, 7],</code> | Level 3, wire 1: 12 squares and 6 turns, starting at index 18 (row, column) (4, 4) and ending at index 7 (2, 3). Consecutive entries are the actual route; only the first/last become dots. |
| 16 | <code>    [6, 11, 16],</code> | Level 3, wire 2: 3 squares and 0 turns, starting at index 6 (row, column) (2, 2) and ending at index 16 (4, 2). Consecutive entries are the actual route; only the first/last become dots. |
| 17 | <code>    [21, 20, 15],</code> | Level 3, wire 3: 3 squares and 1 turns, starting at index 21 (row, column) (5, 2) and ending at index 15 (4, 1). Consecutive entries are the actual route; only the first/last become dots. |
| 18 | <code>    [10, 5, 0],</code> | Level 3, wire 4: 3 squares and 0 turns, starting at index 10 (row, column) (3, 1) and ending at index 0 (1, 1). Consecutive entries are the actual route; only the first/last become dots. |
| 19 | <code>    [1, 2, 3, 4],</code> | Level 3, wire 5: 4 squares and 0 turns, starting at index 1 (row, column) (1, 2) and ending at index 4 (1, 5). Consecutive entries are the actual route; only the first/last become dots. |
| 20 | <code>  ],</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 21 | <code>  [</code> | Begins the full reference answer for 5×5 level 4. |
| 22 | <code>    [6, 5, 0, 1, 2, 7, 8, 3, 4, 9],</code> | Level 4, wire 1: 10 squares and 7 turns, starting at index 6 (row, column) (2, 2) and ending at index 9 (2, 5). Consecutive entries are the actual route; only the first/last become dots. |
| 23 | <code>    [14, 19, 24],</code> | Level 4, wire 2: 3 squares and 0 turns, starting at index 14 (row, column) (3, 5) and ending at index 24 (5, 5). Consecutive entries are the actual route; only the first/last become dots. |
| 24 | <code>    [23, 22, 17, 18, 13, 12, 11, 10, 15, 16, 21, 20],</code> | Level 4, wire 3: 12 squares and 8 turns, starting at index 23 (row, column) (5, 4) and ending at index 20 (5, 1). Consecutive entries are the actual route; only the first/last become dots. |
| 25 | <code>  ],</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 26 | <code>  [</code> | Begins the full reference answer for 5×5 level 5. |
| 27 | <code>    [10, 15, 20, 21, 22, 23, 24, 19, 14, 13],</code> | Level 5, wire 1: 10 squares and 3 turns, starting at index 10 (row, column) (3, 1) and ending at index 13 (3, 4). Consecutive entries are the actual route; only the first/last become dots. |
| 28 | <code>    [18, 17, 12, 7, 8, 9, 4, 3, 2],</code> | Level 5, wire 2: 9 squares and 4 turns, starting at index 18 (row, column) (4, 4) and ending at index 2 (1, 3). Consecutive entries are the actual route; only the first/last become dots. |
| 29 | <code>    [1, 0, 5],</code> | Level 5, wire 3: 3 squares and 1 turns, starting at index 1 (row, column) (1, 2) and ending at index 5 (2, 1). Consecutive entries are the actual route; only the first/last become dots. |
| 30 | <code>    [6, 11, 16],</code> | Level 5, wire 4: 3 squares and 0 turns, starting at index 6 (row, column) (2, 2) and ending at index 16 (4, 2). Consecutive entries are the actual route; only the first/last become dots. |
| 31 | <code>  ],</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 32 | <code>  [</code> | Begins the full reference answer for 5×5 level 6. |
| 33 | <code>    [4, 9, 8, 3, 2, 7, 12],</code> | Level 6, wire 1: 7 squares and 4 turns, starting at index 4 (row, column) (1, 5) and ending at index 12 (3, 3). Consecutive entries are the actual route; only the first/last become dots. |
| 34 | <code>    [13, 14, 19, 24, 23],</code> | Level 6, wire 2: 5 squares and 2 turns, starting at index 13 (row, column) (3, 4) and ending at index 23 (5, 4). Consecutive entries are the actual route; only the first/last become dots. |
| 35 | <code>    [18, 17, 22, 21],</code> | Level 6, wire 3: 4 squares and 2 turns, starting at index 18 (row, column) (4, 4) and ending at index 21 (5, 2). Consecutive entries are the actual route; only the first/last become dots. |
| 36 | <code>    [16, 11, 6],</code> | Level 6, wire 4: 3 squares and 0 turns, starting at index 16 (row, column) (4, 2) and ending at index 6 (2, 2). Consecutive entries are the actual route; only the first/last become dots. |
| 37 | <code>    [1, 0, 5, 10, 15, 20],</code> | Level 6, wire 5: 6 squares and 1 turns, starting at index 1 (row, column) (1, 2) and ending at index 20 (5, 1). Consecutive entries are the actual route; only the first/last become dots. |
| 38 | <code>  ],</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 39 | <code>  [</code> | Begins the full reference answer for 5×5 level 7. |
| 40 | <code>    [16, 15, 20],</code> | Level 7, wire 1: 3 squares and 1 turns, starting at index 16 (row, column) (4, 2) and ending at index 20 (5, 1). Consecutive entries are the actual route; only the first/last become dots. |
| 41 | <code>    [21, 22, 23, 24, 19, 14, 9, 4, 3, 2, 1, 0, 5, 10, 11],</code> | Level 7, wire 2: 15 squares and 4 turns, starting at index 21 (row, column) (5, 2) and ending at index 11 (3, 2). Consecutive entries are the actual route; only the first/last become dots. |
| 42 | <code>    [6, 7, 12, 17, 18, 13, 8],</code> | Level 7, wire 3: 7 squares and 3 turns, starting at index 6 (row, column) (2, 2) and ending at index 8 (2, 4). Consecutive entries are the actual route; only the first/last become dots. |
| 43 | <code>  ],</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 44 | <code>  [</code> | Begins the full reference answer for 5×5 level 8. |
| 45 | <code>    [12, 11, 6, 7, 8, 9, 4, 3, 2, 1, 0, 5, 10],</code> | Level 8, wire 1: 13 squares and 5 turns, starting at index 12 (row, column) (3, 3) and ending at index 10 (3, 1). Consecutive entries are the actual route; only the first/last become dots. |
| 46 | <code>    [15, 20, 21, 16, 17, 22],</code> | Level 8, wire 2: 6 squares and 4 turns, starting at index 15 (row, column) (4, 1) and ending at index 22 (5, 3). Consecutive entries are the actual route; only the first/last become dots. |
| 47 | <code>    [23, 18, 13],</code> | Level 8, wire 3: 3 squares and 0 turns, starting at index 23 (row, column) (5, 4) and ending at index 13 (3, 4). Consecutive entries are the actual route; only the first/last become dots. |
| 48 | <code>    [14, 19, 24],</code> | Level 8, wire 4: 3 squares and 0 turns, starting at index 14 (row, column) (3, 5) and ending at index 24 (5, 5). Consecutive entries are the actual route; only the first/last become dots. |
| 49 | <code>  ],</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 50 | <code>  [</code> | Begins the full reference answer for 5×5 level 9. |
| 51 | <code>    [2, 7, 6, 1, 0, 5, 10, 15, 20, 21, 16],</code> | Level 9, wire 1: 11 squares and 6 turns, starting at index 2 (row, column) (1, 3) and ending at index 16 (4, 2). Consecutive entries are the actual route; only the first/last become dots. |
| 52 | <code>    [11, 12, 13, 8, 3],</code> | Level 9, wire 2: 5 squares and 1 turns, starting at index 11 (row, column) (3, 2) and ending at index 3 (1, 4). Consecutive entries are the actual route; only the first/last become dots. |
| 53 | <code>    [4, 9, 14],</code> | Level 9, wire 3: 3 squares and 0 turns, starting at index 4 (row, column) (1, 5) and ending at index 14 (3, 5). Consecutive entries are the actual route; only the first/last become dots. |
| 54 | <code>    [19, 18, 17],</code> | Level 9, wire 4: 3 squares and 0 turns, starting at index 19 (row, column) (4, 5) and ending at index 17 (4, 3). Consecutive entries are the actual route; only the first/last become dots. |
| 55 | <code>    [22, 23, 24],</code> | Level 9, wire 5: 3 squares and 0 turns, starting at index 22 (row, column) (5, 3) and ending at index 24 (5, 5). Consecutive entries are the actual route; only the first/last become dots. |
| 56 | <code>  ],</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 57 | <code>  [</code> | Begins the full reference answer for 5×5 level 10. |
| 58 | <code>    [6, 11, 16, 15, 20, 21],</code> | Level 10, wire 1: 6 squares and 3 turns, starting at index 6 (row, column) (2, 2) and ending at index 21 (5, 2). Consecutive entries are the actual route; only the first/last become dots. |
| 59 | <code>    [22, 23, 24, 19],</code> | Level 10, wire 2: 4 squares and 1 turns, starting at index 22 (row, column) (5, 3) and ending at index 19 (4, 5). Consecutive entries are the actual route; only the first/last become dots. |
| 60 | <code>    [14, 13, 18, 17, 12, 7, 8, 9, 4, 3, 2, 1, 0, 5, 10],</code> | Level 10, wire 3: 15 squares and 7 turns, starting at index 14 (row, column) (3, 5) and ending at index 10 (3, 1). Consecutive entries are the actual route; only the first/last become dots. |
| 61 | <code>  ],</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 62 | <code>]</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |

## src/games/colorlink/rules.ts

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>import type { Pair, Puzzle } from './puzzles'</code> | Imports types only. This module does not depend on React or the DOM and can run in Node tests. |
| 2 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 3 | <code>export type Paths = Record&lt;number, number[]&gt;</code> | A numeric pair ID maps to an ordered number array. The order, not just membership, defines which squares the wire connects. |
| 4 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 5 | <code>/** Dots restart a wire; existing wire cells resume or trim its saved route. */</code> | Documents the difference between restarting from a dot and resuming elsewhere. |
| 6 | <code>export function startPath(puzzle: Puzzle, paths: Paths, cell: number): { pairId: number; paths: Paths } &#124; null {</code> | Exports a pure starter returning an active pair ID plus paths, or null for an unusable starting square. |
| 7 | <code>  const endpoint = puzzle.pairs.find(pair =&gt; pair.endpoint.includes(cell))</code> | Searches fixed endpoints before looking for existing wires. This establishes dot-restart priority even when a dot is already covered by a wire. |
| 8 | <code>  if (endpoint) return { pairId: endpoint.id, paths: { ...paths, [endpoint.id]: [cell] } }</code> | Restarts the endpoint's pair with a one-cell array. Spreading the outer map retains other wires without modifying the original. |
| 9 | <code>  const owner = puzzle.pairs.find(pair =&gt; paths[pair.id]?.includes(cell))</code> | Finds the pair owning this existing wire square. Missing wire arrays are safe because optional chaining returns undefined. |
| 10 | <code>  if (!owner) return null</code> | Empty squares cannot begin a wire, so return null. |
| 11 | <code>  const path = paths[owner.id]</code> | Reads the owning wire's ordered route. |
| 12 | <code>  const index = path.indexOf(cell)</code> | Finds the selected square's position along that route, not its position on the board. |
| 13 | <code>  return {</code> | Begins the returned starter result. |
| 14 | <code>    pairId: owner.id,</code> | Reports which pair subsequent movement should edit. |
| 15 | <code>    paths: index === path.length - 1 ? paths : { ...paths, [owner.id]: path.slice(0, index + 1) },</code> | A tip returns the exact same paths object, preserving no-op detection. A middle square creates a map copy containing only the prefix through that square. slice's exclusive end requires index plus one. |
| 16 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 17 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 18 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 19 | <code>export function areAdjacent(a: number, b: number, size: number): boolean {</code> | Exports the single-step geometry test. |
| 20 | <code>  return Math.abs(Math.floor(a / size) - Math.floor(b / size)) + Math.abs(a % size - b % size) === 1</code> | Calculates absolute row difference plus absolute column difference and requires exactly one. This accepts orthogonal neighbors and rejects diagonals, staying in place, and row-edge wrap. |
| 21 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 22 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 23 | <code>export function isConnected(pair: Pair, path: number[] = []): boolean {</code> | Exports endpoint connection checking. Defaulting an absent path to an empty array avoids repeated caller-side existence checks. |
| 24 | <code>  return path.length &gt;= 2 &amp;&amp; (</code> | Requires at least two squares and then one of the two endpoint orientations. |
| 25 | <code>    path[0] === pair.endpoint[0] &amp;&amp; path.at(-1) === pair.endpoint[1] &#124;&#124;</code> | Accepts the first endpoint as the start and second endpoint as the end. at(-1) reads the final array element. |
| 26 | <code>    path[0] === pair.endpoint[1] &amp;&amp; path.at(-1) === pair.endpoint[0]</code> | Accepts the reversed endpoint orientation as equally valid. AND binds more tightly than OR inside this expression. |
| 27 | <code>  )</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 28 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 29 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 30 | <code>/** An invalid move returns the same object; a valid move creates a new one. */</code> | Documents the object-identity contract used by event handlers and Undo logic. |
| 31 | <code>export function extendPath(puzzle: Puzzle, paths: Paths, pairId: number, cell: number): Paths {</code> | Exports one-step extension/backtracking as a pure function. |
| 32 | <code>  const pair = puzzle.pairs.find(item =&gt; item.id === pairId)</code> | Finds the required pair definition by ID. |
| 33 | <code>  const path = paths[pairId]</code> | Reads that pair's current path. |
| 34 | <code>  if (!pair &#124;&#124; !path?.length &#124;&#124; !Number.isInteger(cell) &#124;&#124; cell &lt; 0 &#124;&#124; cell &gt;= puzzle.size ** 2) return paths</code> | Rejects a missing pair, empty wire, fractional/invalid cell, or out-of-bounds cell. The exponent operator squares board size to get its cell count. |
| 35 | <code>  const previous = path.indexOf(cell)</code> | Searches this wire for the proposed cell before considering forward extension. |
| 36 | <code>  if (previous &gt;= 0) {</code> | An index of zero or greater means the player is revisiting this wire. |
| 37 | <code>    if (previous === path.length - 1) return paths</code> | Revisiting its current tip does nothing and preserves object identity. |
| 38 | <code>    return { ...paths, [pairId]: path.slice(0, previous + 1) }</code> | Revisiting an earlier square backtracks by creating a shortened route and copied outer map. This branch also works for a completed wire. |
| 39 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 40 | <code>  if (isConnected(pair, path) &#124;&#124; !areAdjacent(path[path.length - 1], cell, puzzle.size)) return paths</code> | Forward extension cannot continue past the matching dot or jump across nonadjacent squares. |
| 41 | <code>  if (puzzle.pairs.some(other =&gt; other.id !== pairId &amp;&amp; other.endpoint.includes(cell))) return paths</code> | Rejects passing through a foreign pair's endpoint, including endpoints with no wire drawn yet. |
| 42 | <code>  if (Object.entries(paths).some(([id, wire]) =&gt; Number(id) !== pairId &amp;&amp; wire.includes(cell))) return paths</code> | Rejects occupied cells in any other wire. Object.entries returns string keys even for numeric object properties, so Number(id) makes the comparison match pairId's numeric type. |
| 43 | <code>  return { ...paths, [pairId]: [...path, cell] }</code> | Appends the cell to a new array and puts that array in a new outer map. Prior snapshots remain untouched. |
| 44 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 45 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 46 | <code>export function isSolved(puzzle: Puzzle, paths: Paths): boolean {</code> | Exports complete board validation, independent of any stored model solution. |
| 47 | <code>  const occupied = new Set&lt;number&gt;()</code> | Creates a fresh set that records every cell visited by any required wire. |
| 48 | <code>  for (const pair of puzzle.pairs) {</code> | Iterates the puzzle's required pairs rather than trusting whatever entries happen to exist in paths. |
| 49 | <code>    const path = paths[pair.id] ?? []</code> | Treats an undrawn pair as an empty path. |
| 50 | <code>    if (!isConnected(pair, path)) return false</code> | Rejects a pair whose path does not terminate at its own two endpoints. |
| 51 | <code>    for (let i = 0; i &lt; path.length; i++) {</code> | Iterates every square of this wire in order. |
| 52 | <code>      const cell = path[i]</code> | Names the current flat cell index for the checks below. |
| 53 | <code>      if (!Number.isInteger(cell) &#124;&#124; cell &lt; 0 &#124;&#124; cell &gt;= puzzle.size ** 2 &#124;&#124; occupied.has(cell)) return false</code> | Rejects invalid indexes and any previously visited cell, catching both cross-wire overlap and self-repetition. |
| 54 | <code>      if (i &gt; 0 &amp;&amp; !areAdjacent(path[i - 1], cell, puzzle.size)) return false</code> | Starting with the second square, requires adjacency to the preceding square. The initial cell has no predecessor to compare. |
| 55 | <code>      occupied.add(cell)</code> | Records this validated square globally. |
| 56 | <code>    }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 57 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 58 | <code>  return occupied.size === puzzle.size ** 2</code> | Once all pairs pass, requires exactly size squared unique occupied cells. All-pairs-connected with gaps still fails. |
| 59 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |

## src/games/colorlink/Colorlink.tsx

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'</code> | Imports state and ref hooks. CSSProperties describes inline styles; event types describe React events for a particular DOM element. Type-only imports disappear from JavaScript. |
| 2 | <code>import GameList from '../../components/GameList'</code> | Imports the collection navigation component shared by every game. |
| 3 | <code>import GameStatus from '../../components/GameStatus'</code> | Imports the shared status label and its colored indicator. |
| 4 | <code>import HowToPlay from '../../components/HowToPlay'</code> | Imports the reusable instructions dialog. |
| 5 | <code>import PuzzleResult from '../../components/PuzzleResult'</code> | Imports the same completion dialog used by Sudoku and Nonograms. |
| 6 | <code>import { useGameClock } from '../../hooks/useGameClock'</code> | Imports the timer hook, which reports elapsed whole seconds while enabled and visible. |
| 7 | <code>import { formatTime } from '../../utils/formatTime'</code> | Imports the seconds-to-minutes formatting helper. |
| 8 | <code>import type { GameName } from '../catalog'</code> | Imports the union of allowed navigation IDs; it catches misspelled game names at compile time. |
| 9 | <code>import { nextPuzzle, PUZZLES, SIZES, type Puzzle } from './puzzles'</code> | Imports the next-board selector, full catalog, supported sizes, and compile-time puzzle shape. |
| 10 | <code>import { extendPath, isConnected, isSolved, startPath, type Paths } from './rules'</code> | Imports the pure rule functions and the type describing the player's wires. |
| 11 | <code>import './Colorlink.css'</code> | Loads this game's CSS through Vite. This import has a styling side effect rather than returning a value. |
| 12 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 13 | <code>type Stroke = { pairId: number; before: Paths; pointerId: number &#124; null }</code> | Defines a drawing transaction: the active pair, the original paths snapshot, and the pointer identifier. A null pointer identifier denotes keyboard drawing. |
| 14 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 15 | <code>export default function ColorLink({ onSelectGame }: { onSelectGame: (game: GameName) =&gt; void }) {</code> | Declares and exports the React component. Destructuring extracts the navigation callback from props. Its type accepts a GameName and returns no value. |
| 16 | <code>  const [puzzle, setPuzzle] = useState(() =&gt; nextPuzzle(5))</code> | Initializes the current puzzle lazily: React calls the function for initial state instead of computing a new puzzle on every render. |
| 17 | <code>  const [paths, setPaths] = useState&lt;Paths&gt;({})</code> | Stores the current visible wires. An empty object means no wire has been drawn. The generic parameter checks every subsequent update against Paths. |
| 18 | <code>  const [history, setHistory] = useState&lt;Paths[]&gt;([])</code> | Stores an array of pre-drawing snapshots. This is an undo stack, with the most recent entry at the end. |
| 19 | <code>  const [seconds, setSeconds] = useState(0)</code> | Starts elapsed time at zero seconds. |
| 20 | <code>  const [selected, setSelected] = useState(0)</code> | Starts keyboard selection at flat cell index zero, the top-left square. |
| 21 | <code>  const [drawing, setDrawing] = useState(false)</code> | Tracks whether a drawing is in progress. This state drives rendering and keeps a temporary gesture from being reported as a committed win. |
| 22 | <code>  const [showHelp, setShowHelp] = useState(false)</code> | Controls whether the instructions component is mounted. |
| 23 | <code>  const [completed, setCompleted] = useState&lt;Set&lt;number&gt;&gt;(() =&gt; new Set())</code> | Lazily creates a set of completed puzzle IDs. A set prevents replaying a level from increasing the completion count twice. |
| 24 | <code>  const [message, setMessage] = useState('Start at a numbered dot. Connect matching pairs and fill every square.')</code> | Stores the message displayed and announced below the board. |
| 25 | <code>  const board = useRef&lt;HTMLDivElement&gt;(null)</code> | Holds the board DOM element after mounting. It starts null and is used for pointer capture and geometry. |
| 26 | <code>  const buttons = useRef&lt;(HTMLButtonElement &#124; null)[]&gt;([])</code> | Holds each button DOM element by cell index so keyboard navigation can move actual browser focus. |
| 27 | <code>  // Refs let successive pointer events read the latest path before React renders.</code> | Explains why immediate refs accompany rendered state: pointer events must see the most recent route even before React has committed a render. |
| 28 | <code>  const currentPaths = useRef&lt;Paths&gt;({})</code> | Stores the latest paths synchronously. Changing a ref alone does not re-render the component. |
| 29 | <code>  const stroke = useRef&lt;Stroke &#124; null&gt;(null)</code> | Stores the active transaction, or null when no drawing is underway. It survives renders without independently scheduling one. |
| 30 | <code>  const { size } = puzzle</code> | Extracts size from the current puzzle for shorter expressions below. |
| 31 | <code>  const level = PUZZLES.findIndex(item =&gt; item.id === puzzle.id) + 1</code> | Finds the current puzzle's position in the catalog and adds one to produce the human-readable level number. Puzzle ID 50 is displayed as level 1. |
| 32 | <code>  const won = !drawing &amp;&amp; isSolved(puzzle, paths)</code> | Requires a solved board and no active gesture. A solving extension calls finish automatically, causing drawing to become false. |
| 33 | <code>  const connected = puzzle.pairs.filter(pair =&gt; isConnected(pair, paths[pair.id])).length</code> | Filters pairs by endpoint connection and counts the result. A connected pair alone does not imply the board is solved. |
| 34 | <code>  const filled = new Set(Object.values(paths).flat()).size</code> | Flattens all current paths, removes duplicate indexes with a Set, and counts distinct wire-covered cells. Undrawn dots are not included in this counter. |
| 35 | <code>  useGameClock((history.length &gt; 0 &#124;&#124; drawing) &amp;&amp; !won &amp;&amp; !showHelp, elapsed =&gt; setSeconds(value =&gt; value + elapsed))</code> | Enables the clock after an edit or during drawing, unless won or showing help. The functional setter adds ticks to the latest seconds value instead of a stale render's value. |
| 36 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 37 | <code>  function updatePaths(next: Paths) {</code> | Declares the helper that keeps immediate and rendered paths synchronized. |
| 38 | <code>    currentPaths.current = next</code> | Changes the ref immediately, so the next pointer sample sees this exact object. |
| 39 | <code>    setPaths(next)</code> | Schedules React to render the same object. Event handlers continue running before that render necessarily happens. |
| 40 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 41 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 42 | <code>  function finish(cancel = false) {</code> | Declares gesture completion. Cancel defaults to false, meaning save unless explicitly cancelled. |
| 43 | <code>    const current = stroke.current</code> | Reads the active transaction into a local variable before clearing it. |
| 44 | <code>    if (!current) return</code> | Does nothing when a second finish event arrives without an active gesture. |
| 45 | <code>    stroke.current = null</code> | Clears the ref first. Releasing pointer capture below may fire another event, which must not cancel an already saved wire. |
| 46 | <code>    setDrawing(false)</code> | Updates visible interaction state and allows solved-state detection. |
| 47 | <code>    if (cancel) updatePaths(current.before)</code> | Cancellation restores the whole snapshot from before this gesture, including any route removed when starting in the middle. |
| 48 | <code>    else if (currentPaths.current !== current.before) setHistory(previous =&gt; [...previous, current.before])</code> | Saves one undo snapshot only if the paths object changed. Starting at a tip and releasing without changing it does not consume an undo entry. |
| 49 | <code>    if (current.pointerId !== null &amp;&amp; board.current?.hasPointerCapture(current.pointerId)) {</code> | Checks that this was pointer input and that the board still owns its capture. Optional chaining tolerates the board ref being null. |
| 50 | <code>      board.current.releasePointerCapture(current.pointerId)</code> | Releases capture so future pointer events follow normal browser targeting again. |
| 51 | <code>    }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 52 | <code>    setMessage(cancel ? 'Drawing cancelled.' : 'Wire saved. Drag from its tip to continue, or from its middle to reroute.')</code> | Reports whether the drawing was cancelled or saved. The ternary chooses between the two messages. |
| 53 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 54 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 55 | <code>  function begin(cell: number, pointerId: number &#124; null) {</code> | Declares the common entry point for pointer and keyboard drawing. The cell is a flat index; null pointerId means keyboard. |
| 56 | <code>    if (won &#124;&#124; showHelp) return false</code> | Blocks edits after a win or while help is displayed, returning false to tell the caller not to capture the pointer. |
| 57 | <code>    finish()</code> | Saves a prior keyboard drawing before starting another transaction. |
| 58 | <code>    const next = startPath(puzzle, currentPaths.current, cell)</code> | Asks the pure rules helper to restart a dot or resume/trim an existing wire. |
| 59 | <code>    if (!next) {</code> | Handles an empty square, which has no wire to start or resume. |
| 60 | <code>      setMessage('Start at a dot or an existing wire.')</code> | Explains which squares can begin a drawing. |
| 61 | <code>      return false</code> | Reports failure to the pointer handler, avoiding unnecessary capture. |
| 62 | <code>    }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 63 | <code>    stroke.current = { pairId: next.pairId, before: currentPaths.current, pointerId }</code> | Saves the original paths before applying the resumed or truncated version. Object sharing is safe because rule functions never mutate old routes. |
| 64 | <code>    updatePaths(next.paths)</code> | Applies the helper's new paths to both state and ref. |
| 65 | <code>    setDrawing(true)</code> | Marks the new gesture active. |
| 66 | <code>    setMessage(&#96;Drawing pair ${next.pairId}. Connect to the matching dot.&#96;)</code> | Uses a template literal to insert the chosen pair ID into feedback. |
| 67 | <code>    return true</code> | Reports success so pointerDown can capture this pointer. |
| 68 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 69 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 70 | <code>  function extend(cell: number) {</code> | Declares the common extension function, used by pointer movement and arrow keys. |
| 71 | <code>    const current = stroke.current</code> | Reads the active gesture immediately from its ref. |
| 72 | <code>    if (!current) return</code> | Ignores movement when no drawing is active. |
| 73 | <code>    const next = extendPath(puzzle, currentPaths.current, current.pairId, cell)</code> | Runs collision, endpoint, adjacency, and backtracking rules for this cell. |
| 74 | <code>    if (next !== currentPaths.current) {</code> | Compares references rather than deeply comparing arrays. The rule function returns the original object for rejected/no-op moves. |
| 75 | <code>      updatePaths(next)</code> | Updates the route before checking or saving a win, so finish sees the newest data through currentPaths. |
| 76 | <code>      // Complete the final gesture immediately so pointer and keyboard players</code> | Documents why completing the board also commits the gesture. |
| 77 | <code>      // get the shared win screen without an extra release or Enter press.</code> | Clarifies that a keyboard player should not need another Enter press to win. |
| 78 | <code>      if (isSolved(puzzle, next)) {</code> | Validates the candidate paths, rather than paths from the potentially older render. |
| 79 | <code>        setCompleted(previous =&gt; new Set([...previous, puzzle.id]))</code> | Creates a new set containing prior completed IDs plus this puzzle ID. Replacing the Set object lets React notice a state change. |
| 80 | <code>        finish()</code> | Saves the winning gesture, clears drawing, and releases pointer capture. The next render mounts PuzzleResult. |
| 81 | <code>      }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 82 | <code>    }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 83 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 84 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 85 | <code>  function start(nextSize = size, reset = false, chosen?: Puzzle) {</code> | Starts/reset a board. Omitted nextSize uses the current size; chosen optionally selects an exact catalog puzzle instead of cycling. |
| 86 | <code>    finish(true)</code> | Cancels any active drawing and releases its capture before replacing the board. |
| 87 | <code>    if (!reset) setPuzzle(chosen ?? nextPuzzle(nextSize, puzzle.id))</code> | Reset preserves the puzzle. Otherwise the nullish-coalescing operator uses an explicitly chosen puzzle when supplied, or asks nextPuzzle for another of this size. |
| 88 | <code>    updatePaths({})</code> | Clears every wire in both the ref and rendered state. |
| 89 | <code>    setHistory([])</code> | Clears Undo so it cannot restore a route belonging to another puzzle. |
| 90 | <code>    setSeconds(0)</code> | Restarts elapsed time. |
| 91 | <code>    setSelected(0)</code> | Resets the roving keyboard tab stop to the first cell; this line alone does not call browser focus. |
| 92 | <code>    setMessage(reset ? 'Board cleared. Try a new route.' : 'A fresh set of dots. Fill the board!')</code> | Shows feedback appropriate to resetting or selecting a puzzle. |
| 93 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 94 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 95 | <code>  function undo() {</code> | Declares the Undo action. |
| 96 | <code>    const previous = history.at(-1)</code> | Reads the last snapshot using a negative array index. An empty history produces undefined. |
| 97 | <code>    if (!previous &#124;&#124; drawing &#124;&#124; won) return</code> | Rejects Undo with no history, during drawing, or after winning. |
| 98 | <code>    updatePaths(previous)</code> | Restores the saved paths object, which remains valid because it was never mutated. |
| 99 | <code>    setHistory(items =&gt; items.slice(0, -1))</code> | Removes the last history entry using a nonmutating slice. The end index -1 excludes the last element. |
| 100 | <code>    setMessage('Last wire undone.')</code> | Announces the restored edit. |
| 101 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 102 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 103 | <code>  function pointerDown(event: PointerEvent&lt;HTMLButtonElement&gt;, cell: number) {</code> | Handles pointer presses on an individual cell button. React's type connects currentTarget to HTMLButtonElement. |
| 104 | <code>    if (event.button !== 0 &#124;&#124; stroke.current?.pointerId != null) return</code> | Accepts only the primary button and ignores an additional pointer while one is already drawing. The loose null comparison intentionally treats both null and undefined as absent. |
| 105 | <code>    event.preventDefault()</code> | Prevents default pointer behavior such as competing selection/focus behavior; the handler sets focus explicitly. |
| 106 | <code>    setSelected(cell)</code> | Updates the selected cell used by keyboard navigation and tabIndex. |
| 107 | <code>    buttons.current[cell]?.focus({ preventScroll: true })</code> | Moves browser focus without scrolling the page. Optional chaining handles a missing button ref. |
| 108 | <code>    if (begin(cell, event.pointerId)) board.current?.setPointerCapture(event.pointerId)</code> | Starts/resumes the gesture; only a successful start captures that pointer on the board. Capture keeps move/up events arriving even beyond the initial button. |
| 109 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 110 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 111 | <code>  function pointerMove(event: PointerEvent&lt;HTMLDivElement&gt;) {</code> | Handles captured movement at board level rather than registering a separate drawing handler on every cell. |
| 112 | <code>    if (stroke.current?.pointerId !== event.pointerId) return</code> | Rejects moves from any pointer other than the one that started this drawing. |
| 113 | <code>    const bounds = event.currentTarget.getBoundingClientRect()</code> | Reads the board's position and dimensions in viewport pixels. |
| 114 | <code>    const col = Math.floor((event.clientX - bounds.left) / bounds.width * size)</code> | Subtracts the board's left edge, normalizes by board width, multiplies by column count, and floors to an integer column. |
| 115 | <code>    const row = Math.floor((event.clientY - bounds.top) / bounds.height * size)</code> | Performs the equivalent conversion for the row using viewport Y and board height. |
| 116 | <code>    if (col &lt; 0 &#124;&#124; col &gt;= size &#124;&#124; row &lt; 0 &#124;&#124; row &gt;= size) return</code> | Ignores samples outside the board; clipping prevents an out-of-bounds index from being constructed here. |
| 117 | <code>    // Fill skipped squares during fast straight drags; never guess a diagonal turn.</code> | Describes interpolation: fast straight drags may skip browser samples, but the code will not invent a corner for diagonal input. |
| 118 | <code>    const current = stroke.current</code> | Gets the active transaction again for local use. |
| 119 | <code>    if (!current) return</code> | Stops if the transaction has already ended. |
| 120 | <code>    const tail = currentPaths.current[current.pairId].at(-1)!</code> | Reads the current wire tip. The non-null assertion only affects TypeScript; begin/startPath guarantees a nonempty path during a gesture. |
| 121 | <code>    const cell = row * size + col</code> | Converts the target row and column into one cell index. |
| 122 | <code>    if (Math.floor(tail / size) !== row &amp;&amp; tail % size !== col) return</code> | Accepts only targets in the same row or column as the tip. A diagonal sample is ignored until an unambiguous straight sample arrives. |
| 123 | <code>    const step = Math.floor(tail / size) === row ? Math.sign(cell - tail) : Math.sign(cell - tail) * size</code> | A horizontal step is +1 or -1; a vertical step is +size or -size. Math.sign determines direction; zero means no movement. |
| 124 | <code>    if (!step) return</code> | Avoids a zero-increment loop when the pointer remains in the same square. |
| 125 | <code>    for (let nextCell = tail + step; step &gt; 0 ? nextCell &lt;= cell : nextCell &gt;= cell; nextCell += step) {</code> | Walks every intervening cell toward the sampled target. The loop condition changes according to step direction. |
| 126 | <code>      const before = currentPaths.current</code> | Remembers the current object reference before attempting this intermediate step. |
| 127 | <code>      extend(nextCell)</code> | Applies full legal-move checks to the intermediate cell, preventing a fast drag from skipping obstacles. |
| 128 | <code>      if (before === currentPaths.current) break</code> | A rejected/no-op extension returns the same object, so interpolation stops at the first blocked cell. A solved gesture also stops subsequent useful extensions. |
| 129 | <code>    }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 130 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 131 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 132 | <code>  function keyDown(event: KeyboardEvent&lt;HTMLDivElement&gt;) {</code> | Handles keyboard movement bubbling from a focused cell to the board. |
| 133 | <code>    if (event.altKey &#124;&#124; event.ctrlKey &#124;&#124; event.metaKey &#124;&#124; showHelp &#124;&#124; stroke.current?.pointerId != null) return</code> | Leaves modified browser shortcuts alone, ignores help state, and prevents keyboard input from interfering with an active pointer drawing. |
| 134 | <code>    if (event.key === 'Escape') {</code> | Recognizes the cancel key before considering directional movement. |
| 135 | <code>      event.preventDefault()</code> | Prevents Escape's default action when handling it as drawing cancellation. |
| 136 | <code>      finish(true)</code> | Restores the snapshot from before this gesture. |
| 137 | <code>      return</code> | Stops so Escape is not processed as a movement key. |
| 138 | <code>    }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 139 | <code>    const offsets: Record&lt;string, [number, number]&gt; = {</code> | Defines a lookup mapping key names to row/column delta tuples. |
| 140 | <code>      ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],</code> | Specifies all four directions: up/down change rows; left/right change columns. |
| 141 | <code>    }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 142 | <code>    const offset = offsets[event.key]</code> | Looks up the pressed key. Other keys produce undefined. |
| 143 | <code>    if (!offset) return</code> | Leaves unrelated keys to native button/browser behavior, including Enter and Space activation. |
| 144 | <code>    event.preventDefault()</code> | Prevents arrow keys from scrolling the page while navigating this board. |
| 145 | <code>    const row = Math.floor(selected / size) + offset[0]</code> | Computes the proposed row from the selected cell and the row delta. |
| 146 | <code>    const col = selected % size + offset[1]</code> | Computes the proposed column independently, avoiding wrap between row ends. |
| 147 | <code>    if (row &lt; 0 &#124;&#124; row &gt;= size &#124;&#124; col &lt; 0 &#124;&#124; col &gt;= size) return</code> | Prevents focus movement beyond any board edge. |
| 148 | <code>    const cell = row * size + col</code> | Converts the valid proposed coordinates back into a flat cell index. |
| 149 | <code>    setSelected(cell)</code> | Updates the single cell that participates in normal Tab navigation. |
| 150 | <code>    buttons.current[cell]?.focus()</code> | Moves actual focus to that cell button, keeping DOM focus and selected state aligned. |
| 151 | <code>    if (!won) extend(cell)</code> | Extends an active wire if the puzzle is not won. extend itself ignores the call when no gesture exists, so arrows can also simply navigate. |
| 152 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 153 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 154 | <code>  function activate(cell: number) {</code> | Handles native keyboard/assistive button activation. |
| 155 | <code>    if (stroke.current) finish()</code> | When already drawing, Enter or Space saves the current gesture. |
| 156 | <code>    else begin(cell, null)</code> | Otherwise starts/resumes at this cell with no pointer identifier. |
| 157 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 158 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 159 | <code>  return (</code> | Begins the JSX returned to React; JSX describes elements and child components. |
| 160 | <code>    &lt;main id="top" className="colorlink-game"&gt;</code> | Supplies the page's main landmark, anchor target, and game-specific class for styling. |
| 161 | <code>      &lt;section className="intro"&gt;</code> | Groups the shared introductory title area. |
| 162 | <code>        &lt;div className="eyebrow"&gt;&lt;span className="eyebrow-line" /&gt; FIND YOUR CONNECTION &lt;span className="eyebrow-line" /&gt;&lt;/div&gt;</code> | Renders decorative rules around the eyebrow text, using existing site classes. |
| 163 | <code>        &lt;h1&gt;Color Link&lt;span className="title-dot"&gt;.&lt;/span&gt;&lt;/h1&gt;</code> | Displays the game's main heading with a separately styled punctuation mark. |
| 164 | <code>        &lt;p&gt;A pair of dots. A winding wire. Everything connected.&lt;/p&gt;</code> | Displays introductory copy; it does not participate in rules or state. |
| 165 | <code>      &lt;/section&gt;</code> | Closes the section element; subsequent elements are siblings or return to the parent. |
| 166 | <code>      &lt;div className="game-layout"&gt;</code> | Uses the shared outer layout for the game column and separate collection/help sidebar. |
| 167 | <code>        &lt;section className="game-column" aria-label="Color Link game"&gt;</code> | Labels the main game column for assistive technology. |
| 168 | <code>          &lt;div className="mode-bar" role="group" aria-label="Board size"&gt;</code> | Groups the three board-size controls under an accessible name. |
| 169 | <code>            {SIZES.map(option =&gt; &lt;button key={option} className={&#96;mode-button${size === option ? ' active' : ''}&#96;}</code> | Maps sizes into buttons. The key gives React a stable identity; the active class is added only for the selected size. |
| 170 | <code>              aria-pressed={size === option} onClick={() =&gt; start(option)}&gt;{option} × {option}&lt;/button&gt;)}</code> | Exposes selected state through aria-pressed and starts the clicked board size. The handler is deferred until click, rather than calling start during render. |
| 171 | <code>          &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 172 | <code>          &lt;div className="game-card"&gt;</code> | Opens the white main game card. |
| 173 | <code>            &lt;div className="game-card-top"&gt;</code> | Opens the card header row. |
| 174 | <code>              &lt;div&gt;&lt;span className="aside-kicker"&gt;NO LOOSE ENDS&lt;/span&gt;&lt;h2&gt;{won ? 'All connected.' : 'Make a connection.'}&lt;/h2&gt;&lt;/div&gt;</code> | Displays the kicker and changes the heading after a win using a ternary. |
| 175 | <code>              &lt;button className="new-game" onClick={() =&gt; start()}&gt;New puzzle ↗&lt;/button&gt;</code> | Advances within the current size when clicked. The arrow is display text. |
| 176 | <code>            &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 177 | <code>            &lt;div className="stats-row"&gt;</code> | Opens the shared three-column statistics row. |
| 178 | <code>              &lt;div className="stat"&gt;&lt;div&gt;&lt;span className="stat-label"&gt;TIME&lt;/span&gt;&lt;strong&gt;{formatTime(seconds)}&lt;/strong&gt;&lt;/div&gt;&lt;/div&gt;</code> | Formats and displays elapsed seconds as minutes:seconds. |
| 179 | <code>              &lt;div className="stat"&gt;&lt;div&gt;&lt;span className="stat-label"&gt;PAIRS&lt;/span&gt;&lt;strong&gt;{connected}/{puzzle.pairs.length}&lt;/strong&gt;&lt;/div&gt;&lt;/div&gt;</code> | Shows connected pairs divided by the total required pair count. |
| 180 | <code>              &lt;div className="stat"&gt;&lt;div&gt;&lt;span className="stat-label"&gt;FILLED&lt;/span&gt;&lt;strong&gt;{Math.round(filled / (size * size) * 100)}%&lt;/strong&gt;&lt;/div&gt;&lt;/div&gt;</code> | Divides covered cells by total board cells, multiplies by 100, and rounds to a whole percentage. |
| 181 | <code>            &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 182 | <code>            &lt;div className="colorlink-play"&gt;</code> | Opens the inner play region, which is also the CSS size-query container. |
| 183 | <code>              &lt;div className="board-meta"&gt;&lt;GameStatus status={won ? 'won' : filled ? 'playing' : 'ready'} wonLabel="ALL CONNECTED" /&gt;&lt;span&gt;{size} × {size}&lt;/span&gt;&lt;/div&gt;</code> | Chooses won/playing/ready status and displays dimensions. A board with no drawn wire cells is considered ready here. |
| 184 | <code>              &lt;div className="colorlink-board-layout"&gt;</code> | Opens the inner three-column layout that keeps the grid centered while placing levels on its right. |
| 185 | <code>              &lt;div ref={board} className="colorlink-board" role="group" aria-label="Color Link board. Arrow keys move. Enter or Space starts, resumes, or saves a wire. Escape cancels."</code> | Connects the board ref and provides a group label including keyboard instructions. This is the pointer-capture element. |
| 186 | <code>                style={{ '--link-size': size } as CSSProperties} onKeyDown={keyDown} onPointerMove={pointerMove}</code> | Passes size to CSS using --link-size. The type assertion permits a custom CSS property. Registers shared movement and keyboard handlers. |
| 187 | <code>                onPointerUp={event =&gt; { if (stroke.current?.pointerId === event.pointerId) finish() }}</code> | Saves only when the released pointer matches this gesture's identifier. |
| 188 | <code>                onPointerCancel={event =&gt; { if (stroke.current?.pointerId === event.pointerId) finish(true) }}</code> | Rolls back when the browser cancels this pointer, rather than saving an incomplete accidental gesture. |
| 189 | <code>                onLostPointerCapture={event =&gt; { if (stroke.current?.pointerId === event.pointerId) finish(true) }}&gt;</code> | Rolls back unexpected capture loss. finish clears the stroke first on normal release, so the normal loss event does nothing. |
| 190 | <code>                {Array.from({ length: size * size }, (_, cell) =&gt; {</code> | Creates one button per square. The unused first callback parameter is conventionally named underscore; cell is the generated array index. |
| 191 | <code>                  const pair = puzzle.pairs.find(item =&gt; item.endpoint.includes(cell))</code> | Checks whether this square is one of the puzzle's fixed endpoints. |
| 192 | <code>                  const owner = puzzle.pairs.find(item =&gt; paths[item.id]?.includes(cell))</code> | Checks which existing wire, if any, currently covers this square. Optional chaining handles undrawn pairs. |
| 193 | <code>                  return &lt;button key={cell} ref={element =&gt; { buttons.current[cell] = element }}</code> | Stores the cell button ref by index and uses the cell index as its stable React key. |
| 194 | <code>                    className="colorlink-cell" tabIndex={selected === cell ? 0 : -1} aria-disabled={won}</code> | Only the selected square has tabIndex zero; all other cells use -1. aria-disabled announces the won state, while handlers enforce the actual edit block. |
| 195 | <code>                    aria-label={&#96;Row ${Math.floor(cell / size) + 1}, column ${cell % size + 1}: ${pair ? &#96;dot ${pair.id}&#96; : owner ? &#96;wire ${owner.id}&#96; : 'empty'}&#96;}</code> | Builds a spoken coordinate and content label. Labels are one-based for people even though internal indexes are zero-based. |
| 196 | <code>                    onFocus={() =&gt; setSelected(cell)} onPointerDown={event =&gt; pointerDown(event, cell)}</code> | Synchronizes selected state on focus and passes the particular cell to pointerDown through a closure. |
| 197 | <code>                    onClick={event =&gt; { if (event.detail === 0 &amp;&amp; !won) activate(cell) }}&gt;</code> | Native keyboard/assistive clicks generally have detail zero. Pointer drawing is already handled on pointerDown, so ordinary mouse clicks must not start a second gesture here. |
| 198 | <code>                    {pair &amp;&amp; &lt;span className="colorlink-dot" style={{ backgroundColor: pair.color }} aria-hidden="true"&gt;{pair.id}&lt;/span&gt;}</code> | Draws a dot only at an endpoint. Its color is inline puzzle data; its number provides a second cue. The button already announces the dot, so the decorative span is hidden from screen readers. |
| 199 | <code>                  &lt;/button&gt;</code> | Closes the button element; subsequent elements are siblings or return to the parent. |
| 200 | <code>                })}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 201 | <code>                &lt;svg className="colorlink-wires" viewBox={&#96;0 0 ${size} ${size}&#96;} aria-hidden="true"&gt;</code> | Opens an SVG whose coordinate system matches the board size, so no manual pixel scaling is required. |
| 202 | <code>                  {puzzle.pairs.map(pair =&gt; &lt;polyline key={pair.id} stroke={pair.color}</code> | Creates a colored polyline for each pair with a stable pair ID key. |
| 203 | <code>                    points={(paths[pair.id] ?? []).map(cell =&gt; &#96;${cell % size + .5},${Math.floor(cell / size) + .5}&#96;).join(' ')} /&gt;)}</code> | For each visited cell, converts its index to its center coordinate by adding 0.5. Missing wires use an empty array; join creates SVG's space-separated point list. |
| 204 | <code>                &lt;/svg&gt;</code> | Closes the svg element; subsequent elements are siblings or return to the parent. |
| 205 | <code>              &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 206 | <code>          &lt;section className="colorlink-levels" aria-labelledby="colorlink-level-title"&gt;</code> | Adds the level picker inside the main card, after the board in DOM order. |
| 207 | <code>            &lt;span className="aside-kicker"&gt;CURRENT LEVEL&lt;/span&gt;</code> | Displays the current-level caption. |
| 208 | <code>            &lt;h3 id="colorlink-level-title"&gt;Level {level}&lt;span&gt; / {PUZZLES.length}&lt;/span&gt;&lt;/h3&gt;</code> | Shows the catalog position and total level count, not the numeric puzzle ID. |
| 209 | <code>            &lt;p&gt;{completed.size} of {PUZZLES.length} completed&lt;/p&gt;</code> | Shows the number of distinct completed levels recorded during this mounted game session. |
| 210 | <code>            {SIZES.map(boardSize =&gt; (</code> | Iterates sizes to group level buttons into 5×5, 7×7, and 9×9 sections. |
| 211 | <code>              &lt;div className="colorlink-level-group" key={boardSize} role="group" aria-label={&#96;${boardSize} by ${boardSize} levels&#96;}&gt;</code> | Gives each size group a stable key and spoken label. |
| 212 | <code>                &lt;span className="colorlink-level-size"&gt;{boardSize} × {boardSize}&lt;/span&gt;</code> | Displays the size caption above that group's buttons. |
| 213 | <code>                &lt;div className="colorlink-level-buttons"&gt;</code> | Opens the compact two-column level-button grid. |
| 214 | <code>                  {PUZZLES.filter(item =&gt; item.size === boardSize).map(item =&gt; {</code> | Filters the full catalog to the group's size, then renders each matching level. |
| 215 | <code>                    const number = PUZZLES.indexOf(item) + 1</code> | Calculates this puzzle's global displayed level number from its position in PUZZLES. |
| 216 | <code>                    const active = item.id === puzzle.id</code> | Determines whether this button corresponds to the current puzzle. |
| 217 | <code>                    const solved = completed.has(item.id)</code> | Looks up completion for the accessible label; the visible button remains just a number. |
| 218 | <code>                    return &lt;button key={item.id} className={&#96;colorlink-level-button${active ? ' active' : ''}&#96;}</code> | Adds the active class to highlight the current level, retaining stable puzzle IDs for keys. |
| 219 | <code>                      aria-current={active ? 'step' : undefined}</code> | Announces the current item in a sequence with aria-current step; undefined omits the attribute on other levels. |
| 220 | <code>                      aria-label={&#96;Level ${number}, ${boardSize} by ${boardSize}${solved ? ', completed' : ''}&#96;}</code> | Gives the number-only button a complete spoken description, including dimensions and completion if applicable. |
| 221 | <code>                      onClick={() =&gt; { if (!active) start(item.size, false, item) }}&gt;</code> | Starts the exact chosen puzzle. Clicking the already active level leaves progress intact. |
| 222 | <code>                      {number}</code> | Displays only its number, as requested. |
| 223 | <code>                    &lt;/button&gt;</code> | Closes the button element; subsequent elements are siblings or return to the parent. |
| 224 | <code>                  })}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 225 | <code>                &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 226 | <code>              &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 227 | <code>            ))}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 228 | <code>          &lt;/section&gt;</code> | Closes the section element; subsequent elements are siblings or return to the parent. |
| 229 | <code>              &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 230 | <code>              &lt;div className="colorlink-actions"&gt;</code> | Groups the board actions below the board/levels layout. |
| 231 | <code>                &lt;button onClick={undo} disabled={!history.length &#124;&#124; drawing &#124;&#124; won}&gt;Undo&lt;/button&gt;</code> | Uses the same guards visibly in the disabled state as undo uses internally. |
| 232 | <code>                &lt;button onClick={() =&gt; start(size, true)}&gt;Reset board&lt;/button&gt;</code> | Clears this puzzle rather than selecting the next one, because reset is true. |
| 233 | <code>              &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 234 | <code>              &lt;p className="colorlink-message" role="status"&gt;{won ? 'Every pair connected. Every square filled. Beautiful!' : connected === puzzle.pairs.length ? 'All pairs connected! Reroute wires to fill the remaining squares.' : message}&lt;/p&gt;</code> | A live status region prioritizes a win message, then an all-pairs-but-unfilled message, otherwise the latest interaction feedback. |
| 235 | <code>              &lt;p className="colorlink-note"&gt;Drag from a dot or wire, or use arrows and Enter. Numbers identify matching colors.&lt;/p&gt;</code> | Shows a static reminder of pointer/keyboard controls and number-based color matching. |
| 236 | <code>            &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 237 | <code>          &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 238 | <code>        &lt;/section&gt;</code> | Closes the section element; subsequent elements are siblings or return to the parent. |
| 239 | <code>        &lt;aside className="sidebar"&gt;</code> | Opens the separate shared help/collection sidebar, which is different from the level picker inside the card. |
| 240 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 241 | <code>          &lt;div className="tip-card"&gt;&lt;span className="tip-icon" aria-hidden="true"&gt;⌁&lt;/span&gt;&lt;span className="aside-kicker"&gt;A QUICK REMINDER&lt;/span&gt;</code> | Displays a decorative symbol and reminder caption. |
| 242 | <code>            &lt;h3&gt;Leave no&lt;br /&gt;square behind.&lt;/h3&gt;&lt;p&gt;Connect matching dots without crossing wires. Every square belongs to a wire. Drag backward to shorten a route.&lt;/p&gt;</code> | Explains the full-coverage and no-crossing rules in ordinary UI text. |
| 243 | <code>            &lt;button onClick={() =&gt; { finish(); setShowHelp(true) }}&gt;How to play →&lt;/button&gt;</code> | Saves any active drawing before opening help, so a keyboard gesture is not left half-active behind the dialog. |
| 244 | <code>          &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 245 | <code>          &lt;GameList activeGame="colorlink" onSelectGame={onSelectGame} /&gt;</code> | Renders collection navigation and passes the parent callback through to it. |
| 246 | <code>          &lt;div className="tiny-note"&gt;&lt;span aria-hidden="true"&gt;ⓘ&lt;/span&gt;&lt;span&gt;Pick any level to start fresh. New puzzle cycles through the current size. Level completion lasts until you reload or switch games.&lt;/span&gt;&lt;/div&gt;</code> | Describes level selection, cycling, and session-only completion tracking. Reloading/unmounting loses this state. |
| 247 | <code>        &lt;/aside&gt;</code> | Closes the aside element; subsequent elements are siblings or return to the parent. |
| 248 | <code>      &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 249 | <code>      &lt;div className="how-strip"&gt;</code> | Opens the shared bottom three-step instruction strip. |
| 250 | <code>        &lt;div&gt;&lt;span className="how-number"&gt;01&lt;/span&gt;&lt;strong&gt;PAIR&lt;/strong&gt;&lt;span&gt;Find matching dots&lt;/span&gt;&lt;/div&gt;</code> | Displays the first instruction: identify matching dots. |
| 251 | <code>        &lt;div&gt;&lt;span className="how-number"&gt;02&lt;/span&gt;&lt;strong&gt;CONNECT&lt;/strong&gt;&lt;span&gt;Draw without crossing&lt;/span&gt;&lt;/div&gt;</code> | Displays the second instruction: connect without crossing. |
| 252 | <code>        &lt;div&gt;&lt;span className="how-number"&gt;03&lt;/span&gt;&lt;strong&gt;FILL&lt;/strong&gt;&lt;span&gt;Use every square&lt;/span&gt;&lt;/div&gt;</code> | Displays the third instruction: cover every cell. |
| 253 | <code>      &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 254 | <code>      {showHelp &amp;&amp; &lt;HowToPlay description="Join each matching pair with a wire and fill the entire grid. Any valid solution counts."</code> | Mounts the shared instructions dialog only while showHelp is true. |
| 255 | <code>        instructions={[</code> | Begins the array of instruction objects passed as one prop. |
| 256 | <code>          { title: 'Start at a dot', description: 'Drag from a numbered dot toward its matching dot. Wires move horizontally or vertically, never diagonally.' },</code> | Supplies the first instruction's title and text. |
| 257 | <code>          { title: 'Keep wires separate', description: 'Wires cannot cross or share squares, or pass through another pair’s dots. The numbers help distinguish colors.' },</code> | Supplies collision and number-identification instructions. |
| 258 | <code>          { title: 'Change your route', description: 'Drag backward along the current wire to shorten it. Drag from a wire?s tip to continue it, or from its middle to redraw the remaining part. Start at either dot to redraw that pair. Undo reverses a whole drawing; Reset board clears every wire.' },</code> | Explains resuming, trimming, restarting, Undo, and Reset. The current text contains a question mark in wire?s; that is a text-encoding blemish, not JavaScript syntax or game behavior. |
| 259 | <code>          { title: 'Play with the keyboard', description: 'Use arrow keys to choose a dot or wire, then Enter or Space to start or resume drawing. Arrows extend the wire. Enter or Space saves it; Escape restores the previous wire. Fill every square and connect every pair to win.' },</code> | Supplies keyboard operation and the complete win condition. |
| 260 | <code>        ]} onClose={() =&gt; setShowHelp(false)} /&gt;}</code> | Closes the instructions array and passes a callback that unmounts the dialog when closed. |
| 261 | <code>      {won &amp;&amp; &lt;PuzzleResult description="You joined every pair and filled the whole board." time={formatTime(seconds)} hints={0}</code> | Mounts the shared result component only after a committed win, passing formatted time and zero hints because this game has no hint action. |
| 262 | <code>        detail={{ label: 'GRID', value: &#96;${size} × ${size}&#96; }} onReplay={() =&gt; start()} /&gt;}</code> | Supplies a grid-size statistic and a Replay callback that advances within the current size. |
| 263 | <code>    &lt;/main&gt;</code> | Closes the main element; subsequent elements are siblings or return to the parent. |
| 264 | <code>  )</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 265 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |

## src/games/colorlink/Colorlink.css

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>.colorlink-play { padding: 0 28px 22px; }</code> | For selector .colorlink-play: padding = 0 28px 22px. Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. |
| 2 | <code>.colorlink-play { container-type: inline-size; }</code> | For selector .colorlink-play: container-type = inline-size. inline-size enables descendant container queries based on this play region’s width rather than the entire viewport. |
| 3 | <code>.colorlink-board-layout {</code> | Starts the rule for .colorlink-board-layout. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 4 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 5 | <code>  grid-template-columns: minmax(160px, 1fr) minmax(0, 500px) minmax(160px, 1fr);</code> | Defines explicit column tracks. repeat makes equal tracks; minmax(0, 1fr) allows a track to shrink below intrinsic content width. Assigned value: minmax(160px, 1fr) minmax(0, 500px) minmax(160px, 1fr). |
| 6 | <code>  gap: 16px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 16px. |
| 7 | <code>  align-items: start;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: start. |
| 8 | <code>  margin: 20px 0;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 20px 0. |
| 9 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 10 | <code>.colorlink-board-layout .colorlink-board { grid-column: 2; margin: 0 auto; }</code> | For selector .colorlink-board-layout .colorlink-board: grid-column = 2. Places the element in a particular parent-grid column. margin = 0 auto. Adds outer spacing; auto horizontal margins center an item when free space remains. |
| 11 | <code>.colorlink-board-layout .colorlink-levels { grid-column: 3; }</code> | For selector .colorlink-board-layout .colorlink-levels: grid-column = 3. Places the element in a particular parent-grid column. |
| 12 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 13 | <code>.colorlink-levels {</code> | Starts the rule for .colorlink-levels. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 14 | <code>  padding: 5px 0 5px 18px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 5px 0 5px 18px. |
| 15 | <code>  border-left: 1px solid var(--line);</code> | Draws or removes the separator at the level panel’s left edge. Assigned value: 1px solid var(--line). |
| 16 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 17 | <code>.colorlink-levels h3 { margin: 10px 0 7px; font: 700 24px/1.1 'Space Grotesk', sans-serif; letter-spacing: -.04em; }</code> | For selector .colorlink-levels h3: margin = 10px 0 7px. Adds outer spacing; auto horizontal margins center an item when free space remains. font = 700 24px/1.1 'Space Grotesk', sans-serif. Sets multiple font properties in one shorthand, including weight, size/line-height, and family. letter-spacing = -.04em. Adjusts the distance between letter glyphs. |
| 18 | <code>.colorlink-levels h3 span { color: var(--muted); font-size: 16px; }</code> | For selector .colorlink-levels h3 span: color = var(--muted). Sets foreground/text color; currentColor in decorative effects inherits this value. font-size = 16px. Sets text size; clamp chooses a fluid value constrained by minimum and maximum. |
| 19 | <code>.colorlink-levels p { margin: 0; color: var(--muted); font-size: 12px; }</code> | For selector .colorlink-levels p: margin = 0. Adds outer spacing; auto horizontal margins center an item when free space remains. color = var(--muted). Sets foreground/text color; currentColor in decorative effects inherits this value. font-size = 12px. Sets text size; clamp chooses a fluid value constrained by minimum and maximum. |
| 20 | <code>.colorlink-level-group { margin-top: 12px; }</code> | For selector .colorlink-level-group: margin-top = 12px. Adds spacing before this block. |
| 21 | <code>.colorlink-level-size { display: block; margin-bottom: 8px; color: var(--muted); font-size: 11px; font-weight: 700; }</code> | For selector .colorlink-level-size: display = block. Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. margin-bottom = 8px. Adds spacing after this block. color = var(--muted). Sets foreground/text color; currentColor in decorative effects inherits this value. font-size = 11px. Sets text size; clamp chooses a fluid value constrained by minimum and maximum. font-weight = 700. Sets text emphasis by numeric weight, such as 700 for bold. |
| 22 | <code>.colorlink-level-buttons { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }</code> | For selector .colorlink-level-buttons: display = grid. Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. grid-template-columns = repeat(2, minmax(0, 1fr)). Defines explicit column tracks. repeat makes equal tracks; minmax(0, 1fr) allows a track to shrink below intrinsic content width. gap = 4px. Sets spacing between grid/flex children without adding space outside the group. |
| 23 | <code>.colorlink-level-button {</code> | Starts the rule for .colorlink-level-button. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 24 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 25 | <code>  justify-content: center;</code> | Aligns the whole group of children on the main/inline axis, such as centering number labels inside level buttons. Assigned value: center. |
| 26 | <code>  gap: 6px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 6px. |
| 27 | <code>  margin: 0;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 0. |
| 28 | <code>  padding: 5px 9px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 5px 9px. |
| 29 | <code>  min-height: 28px;</code> | Sets the height floor. Zero on cells permits equal tracks to control their height rather than intrinsic button contents. Assigned value: 28px. |
| 30 | <code>  border: 1px solid var(--line);</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 1px solid var(--line). |
| 31 | <code>  border-radius: 6px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 6px. |
| 32 | <code>  color: var(--ink);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--ink). |
| 33 | <code>  background: var(--soft);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--soft). |
| 34 | <code>  font-size: 11px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 11px. |
| 35 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 36 | <code>.colorlink-level-button:hover { gap: 6px; border-color: var(--green); }</code> | For selector .colorlink-level-button:hover: gap = 6px. Sets spacing between grid/flex children without adding space outside the group. border-color = var(--green). Changes only border color, leaving width and style intact. |
| 37 | <code>.colorlink-level-button.active { border-color: var(--ink); background: var(--ink); color: var(--surface); }</code> | For selector .colorlink-level-button.active: border-color = var(--ink). Changes only border color, leaving width and style intact. background = var(--ink). Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. color = var(--surface). Sets foreground/text color; currentColor in decorative effects inherits this value. |
| 38 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 39 | <code>@container (max-width: 700px) {</code> | Applies these descendant overrides when the play container is no wider than the stated threshold. This stacks the levels without changing grid centering. |
| 40 | <code>  .colorlink-board-layout { grid-template-columns: minmax(0, 1fr); }</code> | For selector .colorlink-board-layout: grid-template-columns = minmax(0, 1fr). Defines explicit column tracks. repeat makes equal tracks; minmax(0, 1fr) allows a track to shrink below intrinsic content width. |
| 41 | <code>  .colorlink-board-layout .colorlink-board,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 42 | <code>  .colorlink-board-layout .colorlink-levels { grid-column: 1; }</code> | For selector .colorlink-board-layout .colorlink-levels: grid-column = 1. Places the element in a particular parent-grid column. |
| 43 | <code>  .colorlink-levels { padding: 18px 0 0; border-left: 0; border-top: 1px solid var(--line); }</code> | For selector .colorlink-levels: padding = 18px 0 0. Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. border-left = 0. Draws or removes the separator at the level panel’s left edge. border-top = 1px solid var(--line). Draws or removes a top separator, used when the level list stacks below the grid. |
| 44 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 45 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 46 | <code>.colorlink-board {</code> | Starts the rule for .colorlink-board. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 47 | <code>  position: relative;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: relative. |
| 48 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 49 | <code>  grid-template-columns: repeat(var(--link-size), minmax(0, 1fr));</code> | Defines explicit column tracks. repeat makes equal tracks; minmax(0, 1fr) allows a track to shrink below intrinsic content width. Assigned value: repeat(var(--link-size), minmax(0, 1fr)). |
| 50 | <code>  grid-template-rows: repeat(var(--link-size), minmax(0, 1fr));</code> | Defines row tracks; for Color Link, equal 1fr rows match equal-width columns instead of letting dot contents determine row heights. Assigned value: repeat(var(--link-size), minmax(0, 1fr)). |
| 51 | <code>  width: 100%;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 100%. |
| 52 | <code>  max-width: 500px;</code> | Caps growth while permitting the box to shrink on smaller screens. Assigned value: 500px. |
| 53 | <code>  aspect-ratio: 1;</code> | Maintains the preferred width-to-height ratio. One produces a square; on a square dot with 50% rounding it produces a circle. Assigned value: 1. |
| 54 | <code>  margin: 20px auto;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 20px auto. |
| 55 | <code>  border: 2px solid var(--green);</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 2px solid var(--green). |
| 56 | <code>  border-radius: 8px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 8px. |
| 57 | <code>  overflow: hidden;</code> | Controls content outside the box: hidden clips rounded board corners; auto allows dialog scrolling. Assigned value: hidden. |
| 58 | <code>  background: var(--surface);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--surface). |
| 59 | <code>  touch-action: none;</code> | none tells the browser that touches here are drawing gestures rather than native scrolling or panning. Assigned value: none. |
| 60 | <code>  user-select: none;</code> | none prevents accidental text selection during dragging. Assigned value: none. |
| 61 | <code>  -webkit-user-select: none;</code> | Provides the corresponding text-selection behavior for WebKit-based browsers. Assigned value: none. |
| 62 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 63 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 64 | <code>.colorlink-cell {</code> | Starts the rule for .colorlink-cell. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 65 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 66 | <code>  place-items: center;</code> | Sets both item-alignment axes together; center puts the dot/number in the middle. Assigned value: center. |
| 67 | <code>  position: relative;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: relative. |
| 68 | <code>  min-width: 0;</code> | Sets the width floor. Zero lets grid children shrink instead of allowing intrinsic text/content to widen the board. Assigned value: 0. |
| 69 | <code>  min-height: 0;</code> | Sets the height floor. Zero on cells permits equal tracks to control their height rather than intrinsic button contents. Assigned value: 0. |
| 70 | <code>  padding: 0;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 0. |
| 71 | <code>  border: 0;</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 0. |
| 72 | <code>  box-shadow: inset -1px -1px var(--line);</code> | Paints shadows or rings. An inset -1px -1px shadow produces cell-edge grid lines without changing track sizes. Assigned value: inset -1px -1px var(--line). |
| 73 | <code>  background: transparent;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: transparent. |
| 74 | <code>  touch-action: none;</code> | none tells the browser that touches here are drawing gestures rather than native scrolling or panning. Assigned value: none. |
| 75 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 76 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 77 | <code>.colorlink-cell:hover { background: var(--soft); }</code> | For selector .colorlink-cell:hover: background = var(--soft). Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. |
| 78 | <code>.colorlink-cell:focus-visible { outline: 3px solid var(--accent); outline-offset: -4px; }</code> | For selector .colorlink-cell:focus-visible: outline = 3px solid var(--accent). Draws a keyboard-focus indicator without taking up layout space. outline-offset = -4px. Moves that indicator outward or, with a negative value, inward to remain visible inside clipped cells. |
| 79 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 80 | <code>.colorlink-dot {</code> | Starts the rule for .colorlink-dot. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 81 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 82 | <code>  place-items: center;</code> | Sets both item-alignment axes together; center puts the dot/number in the middle. Assigned value: center. |
| 83 | <code>  position: relative;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: relative. |
| 84 | <code>  z-index: 2;</code> | Controls stacking priority. Dot spans use a higher level so their circles remain above the SVG wires. Assigned value: 2. |
| 85 | <code>  width: 60%;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 60%. |
| 86 | <code>  aspect-ratio: 1;</code> | Maintains the preferred width-to-height ratio. One produces a square; on a square dot with 50% rounding it produces a circle. Assigned value: 1. |
| 87 | <code>  border-radius: 50%;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 50%. |
| 88 | <code>  color: #fff;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #fff. |
| 89 | <code>  font-size: clamp(12px, 2.5vw, 22px);</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: clamp(12px, 2.5vw, 22px). |
| 90 | <code>  font-weight: 800;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 800. |
| 91 | <code>  text-shadow: 0 1px 3px #0009;</code> | Paints a shadow behind text, helping white numbers remain legible over different dot colors. Assigned value: 0 1px 3px #0009. |
| 92 | <code>  box-shadow: 0 0 0 2px var(--surface);</code> | Paints shadows or rings. An inset -1px -1px shadow produces cell-edge grid lines without changing track sizes. Assigned value: 0 0 0 2px var(--surface). |
| 93 | <code>  pointer-events: none;</code> | none makes the overlay/dot decoration transparent to hit testing so underlying buttons receive input. Assigned value: none. |
| 94 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 95 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 96 | <code>.colorlink-wires { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }</code> | For selector .colorlink-wires: position = absolute. relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. inset = 0. Sets top, right, bottom, and left offsets together; zero fills the reference rectangle. width = 100%. Sets horizontal box size; percentages scale with the containing box. height = 100%. Sets vertical box size; 100% overlays match their containing box. pointer-events = none. none makes the overlay/dot decoration transparent to hit testing so underlying buttons receive input. |
| 97 | <code>.colorlink-wires polyline { fill: none; stroke-width: .24; stroke-linecap: round; stroke-linejoin: round; }</code> | For selector .colorlink-wires polyline: fill = none. Controls SVG interior paint. none keeps a polyline from filling a polygonal region. stroke-width = .24. Sets SVG line thickness in board coordinate units, so wires scale proportionally. stroke-linecap = round. Rounds the open ends of wires instead of leaving flat cuts. stroke-linejoin = round. Rounds wire corners. |
| 98 | <code>.colorlink-actions { display: flex; justify-content: center; gap: 10px; }</code> | For selector .colorlink-actions: display = flex. Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. justify-content = center. Aligns the whole group of children on the main/inline axis, such as centering number labels inside level buttons. gap = 10px. Sets spacing between grid/flex children without adding space outside the group. |
| 99 | <code>.colorlink-actions button {</code> | Starts the rule for .colorlink-actions button. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 100 | <code>  padding: 10px 16px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 10px 16px. |
| 101 | <code>  min-height: 42px;</code> | Sets the height floor. Zero on cells permits equal tracks to control their height rather than intrinsic button contents. Assigned value: 42px. |
| 102 | <code>  border: 1px solid var(--line);</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 1px solid var(--line). |
| 103 | <code>  border-radius: 7px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 7px. |
| 104 | <code>  background: var(--surface);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--surface). |
| 105 | <code>  color: var(--ink);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--ink). |
| 106 | <code>  font-weight: 700;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 700. |
| 107 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 108 | <code>.colorlink-actions button:disabled { opacity: .4; cursor: default; }</code> | For selector .colorlink-actions button:disabled: opacity = .4. Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. cursor = default. Chooses the pointer shape, distinguishing interactive controls from disabled controls. |
| 109 | <code>.colorlink-message { min-height: 40px; margin: 18px auto 8px; color: var(--muted); text-align: center; font-size: 13px; line-height: 1.6; }</code> | For selector .colorlink-message: min-height = 40px. Sets the height floor. Zero on cells permits equal tracks to control their height rather than intrinsic button contents. margin = 18px auto 8px. Adds outer spacing; auto horizontal margins center an item when free space remains. color = var(--muted). Sets foreground/text color; currentColor in decorative effects inherits this value. text-align = center. Aligns inline content within its box. font-size = 13px. Sets text size; clamp chooses a fluid value constrained by minimum and maximum. line-height = 1.6. Controls line-box height; unitless values multiply the current font size. |
| 110 | <code>.colorlink-note { margin: 0; color: var(--muted); text-align: center; font-size: 11px; line-height: 1.6; }</code> | For selector .colorlink-note: margin = 0. Adds outer spacing; auto horizontal margins center an item when free space remains. color = var(--muted). Sets foreground/text color; currentColor in decorative effects inherits this value. text-align = center. Aligns inline content within its box. font-size = 11px. Sets text size; clamp chooses a fluid value constrained by minimum and maximum. line-height = 1.6. Controls line-box height; unitless values multiply the current font size. |
| 111 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 112 | <code>@media (max-width: 620px) {</code> | Applies conditional rules based on viewport size or user preferences such as reduced motion. |
| 113 | <code>  .colorlink-play { padding: 0 14px 18px; }</code> | For selector .colorlink-play: padding = 0 14px 18px. Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. |
| 114 | <code>  .colorlink-game .game-card-top { flex-wrap: wrap; gap: 12px; }</code> | For selector .colorlink-game .game-card-top: flex-wrap = wrap. Sets this property for the matched elements. gap = 12px. Sets spacing between grid/flex children without adding space outside the group. |
| 115 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |

## src/components/GameList.tsx

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>import { GAMES, type GameName } from '../games/catalog'</code> | Imports the central catalog and its derived navigation ID type. |
| 2 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 3 | <code>type GameListProps = {</code> | Begins navigation props. |
| 4 | <code>  activeGame: GameName</code> | Requires the active game ID for highlighting. |
| 5 | <code>  onSelectGame: (game: GameName) =&gt; void</code> | Requires a callback for requesting a game change from App. |
| 6 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 7 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 8 | <code>function GameList({ activeGame, onSelectGame }: GameListProps) {</code> | Declares the navigation component and destructures its props. |
| 9 | <code>  return (</code> | Begins its markup. |
| 10 | <code>    &lt;div className="game-list"&gt;</code> | Opens the collection card. |
| 11 | <code>      &lt;span className="aside-kicker"&gt;THE COLLECTION&lt;/span&gt;</code> | Displays its caption. |
| 12 | <code>      &lt;h3&gt;Pick a game.&lt;/h3&gt;</code> | Displays its heading. |
| 13 | <code>      &lt;div className="game-list-items"&gt;</code> | Opens the navigation button list. |
| 14 | <code>        {GAMES.map((game) =&gt; (</code> | Maps every catalog entry, automatically including Color Link without a separate hardcoded button. |
| 15 | <code>          &lt;button</code> | Begins a game selection button. |
| 16 | <code>            className={activeGame === game.id ? 'active' : ''}</code> | Highlights the selected game's button using the shared active class. |
| 17 | <code>            onClick={() =&gt; onSelectGame(game.id)}</code> | Defers navigation until click and passes this entry's ID to the parent. |
| 18 | <code>            aria-current={activeGame === game.id ? 'page' : undefined}</code> | Announces the current page to assistive technology; other entries omit this attribute. |
| 19 | <code>            key={game.id}</code> | Uses the stable game ID for React list reconciliation. |
| 20 | <code>          &gt;</code> | Finishes the opening button tag after multiline attributes. |
| 21 | <code>            &lt;span className="game-list-number"&gt;{game.number}&lt;/span&gt;</code> | Displays the two-digit collection number, which differs from Color Link's puzzle level number. |
| 22 | <code>            &lt;span&gt;{game.label}&lt;/span&gt;</code> | Displays the game's label from the catalog. |
| 23 | <code>            &lt;span className="game-list-arrow" aria-hidden="true"&gt;</code> | Starts a decorative navigation marker hidden from screen readers. |
| 24 | <code>              {activeGame === game.id ? '●' : '→'}</code> | Chooses a dot for the current game or an arrow for another game. |
| 25 | <code>            &lt;/span&gt;</code> | Closes the span element; subsequent elements are siblings or return to the parent. |
| 26 | <code>          &lt;/button&gt;</code> | Closes the button element; subsequent elements are siblings or return to the parent. |
| 27 | <code>        ))}</code> | Ends the per-entry callback and mapping expression. |
| 28 | <code>      &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 29 | <code>    &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 30 | <code>  )</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 31 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 32 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 33 | <code>export default GameList</code> | Makes this component available as the file's default import. |

## src/components/GameStatus.tsx

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>type GameStatusProps = {</code> | Begins the status component's props type. |
| 2 | <code>  status: 'ready' &#124; 'playing' &#124; 'won' &#124; 'lost'</code> | Restricts status to four valid strings; Color Link uses ready, playing, and won. |
| 3 | <code>  wonLabel?: string</code> | Allows a game-specific win label. |
| 4 | <code>  lostLabel?: string</code> | Allows a game-specific loss label, unused by Color Link. |
| 5 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 6 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 7 | <code>export default function GameStatus({ status, wonLabel = 'GAME COMPLETE', lostLabel = 'GAME OVER' }: GameStatusProps) {</code> | Destructures status and supplies default completion/loss captions when optional props are omitted. |
| 8 | <code>  const label = status === 'playing' ? 'GAME IN PROGRESS'</code> | Selects the in-progress label for playing. |
| 9 | <code>    : status === 'ready' ? 'READY WHEN YOU ARE'</code> | Otherwise selects the ready label for ready. |
| 10 | <code>      : status === 'won' ? wonLabel : lostLabel</code> | Otherwise chooses the supplied win caption for won, or the loss caption for lost. |
| 11 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 12 | <code>  return &lt;span&gt;&lt;span className={&#96;status-pulse ${status}&#96;} aria-hidden="true" /&gt;{label}&lt;/span&gt;</code> | Renders a decorative status dot whose class includes the state, followed by readable text. Hiding the dot from screen readers avoids duplicating the text's meaning. |
| 13 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |

## src/components/HowToPlay.tsx

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>import { useId, useRef } from 'react'</code> | Imports stable accessibility IDs and DOM refs. |
| 2 | <code>import { useModalDialog } from '../hooks/useModalDialog'</code> | Imports the shared native-dialog lifecycle hook. |
| 3 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 4 | <code>type HowToPlayProps = {</code> | Begins the instructions props shape. |
| 5 | <code>  description: string</code> | Requires an introductory description. |
| 6 | <code>  instructions: { title: string; description: string }[]</code> | Requires a list of title/description instruction objects. |
| 7 | <code>  onClose: () =&gt; void</code> | Requires a close callback supplied by the game. |
| 8 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 9 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 10 | <code>export default function HowToPlay({ description, instructions, onClose }: HowToPlayProps) {</code> | Declares the shared instructions component and unpacks props. |
| 11 | <code>  const closeButton = useRef&lt;HTMLButtonElement&gt;(null)</code> | Holds the close button for focus on opening. |
| 12 | <code>  const dialog = useModalDialog(true, closeButton)</code> | Opens a modal immediately while mounted and assigns initial focus to close. |
| 13 | <code>  const titleId = useId()</code> | Creates a collision-free title ID for the accessible dialog name. |
| 14 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 15 | <code>  return (</code> | Begins markup. |
| 16 | <code>    &lt;dialog ref={dialog} className="instructions-backdrop" aria-labelledby={titleId}</code> | Connects the native dialog ref, shared styling, and heading relationship. |
| 17 | <code>      onCancel={event =&gt; { event.preventDefault(); onClose() }}</code> | Routes native Escape cancellation through React's close callback. |
| 18 | <code>      onMouseDown={event =&gt; { if (event.target === event.currentTarget) onClose() }}&gt;</code> | Closes on the backdrop itself, while allowing clicks on inner content. |
| 19 | <code>      &lt;div className="modal"&gt;</code> | Opens the styled instruction card. |
| 20 | <code>        &lt;button ref={closeButton} className="modal-close" onClick={onClose} aria-label="Close instructions"&gt;×&lt;/button&gt;</code> | Renders the focused close button with an explicit spoken label for its multiplication-sign glyph. |
| 21 | <code>        &lt;span className="aside-kicker"&gt;THE RULES ARE SIMPLE&lt;/span&gt;</code> | Displays the instruction caption. |
| 22 | <code>        &lt;h2 id={titleId}&gt;How to play&lt;span className="title-dot"&gt;.&lt;/span&gt;&lt;/h2&gt;</code> | Renders the dialog heading and its decorative punctuation. |
| 23 | <code>        &lt;p&gt;{description}&lt;/p&gt;</code> | Renders the supplied overview. |
| 24 | <code>        {instructions.map((instruction, index) =&gt; (</code> | Iterates the game-specific instruction list with both each item and its zero-based index. |
| 25 | <code>          &lt;div className="instruction" key={instruction.title}&gt;</code> | Uses each title as the stable key, assuming titles are unique within this list. |
| 26 | <code>            &lt;span&gt;{String(index + 1).padStart(2, '0')}&lt;/span&gt;</code> | Converts the one-based instruction number to a two-character string such as 01. |
| 27 | <code>            &lt;div&gt;&lt;strong&gt;{instruction.title}&lt;/strong&gt;&lt;p&gt;{instruction.description}&lt;/p&gt;&lt;/div&gt;</code> | Displays the title and explanation together. |
| 28 | <code>          &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 29 | <code>        ))}</code> | Closes the map expression. |
| 30 | <code>        &lt;button className="modal-play" onClick={onClose}&gt;Got it, let’s play &lt;span aria-hidden="true"&gt;→&lt;/span&gt;&lt;/button&gt;</code> | Provides a second close action beneath the instructions, with a decorative arrow. |
| 31 | <code>      &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 32 | <code>    &lt;/dialog&gt;</code> | Closes the dialog element; subsequent elements are siblings or return to the parent. |
| 33 | <code>  )</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 34 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |

## src/components/PuzzleResult.tsx

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>import { useEffect, useId, useRef, useState } from 'react'</code> | Imports effect timing, generated accessibility IDs, DOM refs, and local state. |
| 2 | <code>import Fireworks from './Fireworks'</code> | Imports the shared decorative celebration component. |
| 3 | <code>import { useModalDialog } from '../hooks/useModalDialog'</code> | Imports native modal opening/closing and focus management. |
| 4 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 5 | <code>type PuzzleResultProps = {</code> | Begins the props type required by the shared results component. |
| 6 | <code>  description: string</code> | Requires descriptive text for this game's result. |
| 7 | <code>  time: string</code> | Requires already-formatted time, rather than raw seconds. |
| 8 | <code>  hints: number</code> | Requires a numeric hint count. Color Link passes zero. |
| 9 | <code>  detail: { label: string; value: string }</code> | Accepts a configurable third statistic such as grid size or Sudoku difficulty. |
| 10 | <code>  onReplay: () =&gt; void</code> | Requires a replay callback supplied by the game. |
| 11 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 12 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 13 | <code>/** Mounted for a completed puzzle; a new puzzle unmounts and resets the celebration. */</code> | Documents lifecycle: mounting starts a new result celebration; unmounting discards its dismissed/ready state. |
| 14 | <code>export default function PuzzleResult({ description, time, hints, detail, onReplay }: PuzzleResultProps) {</code> | Destructures the typed props into the shared result component. |
| 15 | <code>  const [ready, setReady] = useState(false)</code> | Initially delays presentation until ready becomes true. |
| 16 | <code>  const [dismissed, setDismissed] = useState(false)</code> | Remembers whether the player dismissed this instance to view the board. |
| 17 | <code>  const replayButton = useRef&lt;HTMLButtonElement&gt;(null)</code> | Holds the replay button for initial keyboard focus. |
| 18 | <code>  const dialog = useModalDialog(ready &amp;&amp; !dismissed, replayButton)</code> | Opens the native modal only when ready and not dismissed, and focuses the replay button. |
| 19 | <code>  const titleId = useId()</code> | Generates an instance-safe ID for the dialog heading. |
| 20 | <code>  const descriptionId = useId()</code> | Generates a matching ID for its descriptive paragraph. |
| 21 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 22 | <code>  useEffect(() =&gt; {</code> | Schedules preparation after mounting, outside the render itself. |
| 23 | <code>    const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500</code> | Uses no delay when the user prefers reduced motion; otherwise waits half a second to let the final board update be seen. |
| 24 | <code>    const timer = window.setTimeout(() =&gt; setReady(true), delay)</code> | Schedules ready state after the chosen delay. |
| 25 | <code>    return () =&gt; window.clearTimeout(timer)</code> | Clears the pending timer if this component unmounts before it fires. |
| 26 | <code>  }, [])</code> | An empty dependency array makes this a mount/unmount effect rather than rerunning it for every parent render. |
| 27 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 28 | <code>  if (!ready &#124;&#124; dismissed) return null</code> | Renders no DOM while waiting or after dismissal. The component itself remains mounted while the board stays won. |
| 29 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 30 | <code>  return (</code> | Begins result markup. |
| 31 | <code>    &lt;dialog ref={dialog} className="instructions-backdrop puzzle-result-backdrop" aria-labelledby={titleId} aria-describedby={descriptionId}</code> | Connects the native dialog ref and its accessible heading/description. Shared classes provide the backdrop and card appearance. |
| 32 | <code>      onCancel={event =&gt; { event.preventDefault(); setDismissed(true) }}</code> | Intercepts the native cancel action, normally Escape, and stores dismissal in React state. |
| 33 | <code>      onMouseDown={event =&gt; { if (event.target === event.currentTarget) setDismissed(true) }}&gt;</code> | Dismisses only when the backdrop surface itself is pressed; clicks on inner content have a different event target. |
| 34 | <code>      &lt;Fireworks /&gt;</code> | Mounts fireworks inside the modal's top-layer content so they remain visible around the result card. |
| 35 | <code>      &lt;section className="result-dialog result-won"&gt;</code> | Uses the common win-card styling. |
| 36 | <code>        &lt;div className="result-emblem" aria-hidden="true"&gt;✳&lt;/div&gt;</code> | Displays a decorative emblem, excluded from screen-reader announcements. |
| 37 | <code>        &lt;span className="result-kicker"&gt;PUZZLE COMPLETE&lt;/span&gt;</code> | Displays the completion caption. |
| 38 | <code>        &lt;h2 id={titleId}&gt;Beautifully solved!&lt;/h2&gt;</code> | Associates the heading with the dialog's aria-labelledby reference. |
| 39 | <code>        &lt;p id={descriptionId}&gt;{description}&lt;/p&gt;</code> | Associates game-specific explanatory text with aria-describedby. |
| 40 | <code>        &lt;div className="result-stats"&gt;</code> | Opens the three-stat row. |
| 41 | <code>          &lt;div&gt;&lt;span&gt;TIME&lt;/span&gt;&lt;strong&gt;{time}&lt;/strong&gt;&lt;/div&gt;</code> | Displays formatted elapsed time. |
| 42 | <code>          &lt;div&gt;&lt;span&gt;HINTS&lt;/span&gt;&lt;strong&gt;{hints}&lt;/strong&gt;&lt;/div&gt;</code> | Displays the shared hint statistic, even for games such as Color Link that pass zero. |
| 43 | <code>          &lt;div&gt;&lt;span&gt;{detail.label}&lt;/span&gt;&lt;strong&gt;{detail.value}&lt;/strong&gt;&lt;/div&gt;</code> | Displays the caller-provided label/value pair for the third statistic. |
| 44 | <code>        &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 45 | <code>        &lt;button ref={replayButton} className="result-primary" onClick={onReplay}&gt;↻ Play again&lt;/button&gt;</code> | Focuses the primary replay control through its ref and invokes the supplied game callback on click. |
| 46 | <code>        &lt;button className="result-secondary" onClick={() =&gt; setDismissed(true)}&gt;View board →&lt;/button&gt;</code> | Dismisses the modal without resetting the won board, so the player can inspect it. |
| 47 | <code>      &lt;/section&gt;</code> | Closes the section element; subsequent elements are siblings or return to the parent. |
| 48 | <code>    &lt;/dialog&gt;</code> | Closes the dialog element; subsequent elements are siblings or return to the parent. |
| 49 | <code>  )</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 50 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |

## src/hooks/useModalDialog.ts

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>import { useEffect, useRef, type RefObject } from 'react'</code> | Imports the effect hook, DOM ref hook, and compile-time RefObject type. |
| 2 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 3 | <code>/** Native dialogs trap focus; restore the trigger when they close or unmount. */</code> | Documents the native browser focus-trap behavior and the hook's focus restoration responsibility. |
| 4 | <code>export function useModalDialog(open: boolean, initialFocus: RefObject&lt;HTMLElement &#124; null&gt;) {</code> | Accepts whether the modal should be open and a ref to the desired initial focus target. |
| 5 | <code>  const dialog = useRef&lt;HTMLDialogElement&gt;(null)</code> | Creates the dialog DOM ref that the caller must attach to its dialog element. |
| 6 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 7 | <code>  useEffect(() =&gt; {</code> | Performs browser DOM actions after React commits the dialog to the page. |
| 8 | <code>    if (!open) return</code> | Does nothing while closed. |
| 9 | <code>    const element = dialog.current</code> | Captures the current dialog node locally, including for cleanup after its ref changes. |
| 10 | <code>    const previousFocus = document.activeElement</code> | Remembers the element focused before the dialog opens. |
| 11 | <code>    element?.showModal()</code> | Opens the dialog with showModal, placing it in the browser's top layer and making background content inert. |
| 12 | <code>    initialFocus.current?.focus({ preventScroll: true })</code> | Focuses the requested button without scrolling the page. |
| 13 | <code>    return () =&gt; {</code> | Returns the cleanup executed when dependencies change or the component unmounts. |
| 14 | <code>      element?.close()</code> | Closes that particular dialog element if it still exists. |
| 15 | <code>      if (previousFocus instanceof HTMLElement &amp;&amp; previousFocus.isConnected) previousFocus.focus({ preventScroll: true })</code> | Restores focus only if the old target is an actual HTMLElement still connected to the page, avoiding a removed element. |
| 16 | <code>    }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 17 | <code>  }, [open, initialFocus])</code> | Reruns the effect when opening state or initial-focus ref identity changes. |
| 18 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 19 | <code>  return dialog</code> | Returns the ref for attachment to the caller's dialog element. |
| 20 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |

## src/hooks/useGameClock.ts

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>import { useEffect, useEffectEvent } from 'react'</code> | Imports an effect for subscription lifetime and an Effect Event for the latest callback. |
| 2 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 3 | <code>/** Count actual elapsed seconds while the game and browser tab are active. */</code> | Describes counting visible active time rather than assuming every interval callback arrives on time. |
| 4 | <code>export function useGameClock(active: boolean, onTick: (seconds: number) =&gt; void): void {</code> | Defines a hook taking an enabled flag and an elapsed-seconds callback; it has no direct return value. |
| 5 | <code>  const tick = useEffectEvent(onTick)</code> | Wraps onTick so the interval can call the latest callback without recreating the interval whenever the caller renders a fresh function. |
| 6 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 7 | <code>  useEffect(() =&gt; {</code> | Starts or stops timing as an effect, rather than creating intervals during render. |
| 8 | <code>    if (!active) return</code> | Creates no interval while the game says timing is inactive. |
| 9 | <code>    let last = Date.now()</code> | Saves the starting timestamp in milliseconds. |
| 10 | <code>    const onVisibility = () =&gt; { last = Date.now() }</code> | Resets the reference timestamp when tab visibility changes, preventing hidden-tab time from being billed on return. |
| 11 | <code>    const timer = window.setInterval(() =&gt; {</code> | Creates a recurring browser interval. |
| 12 | <code>      const now = Date.now()</code> | Reads the actual wall-clock time when this callback arrives. |
| 13 | <code>      const seconds = Math.floor((now - last) / 1000)</code> | Converts actual elapsed milliseconds into whole seconds, handling delayed callbacks more accurately than blindly adding one. |
| 14 | <code>      if (seconds &gt; 0) {</code> | Skips ticks until at least one whole second elapsed. |
| 15 | <code>        if (!document.hidden) tick(seconds)</code> | Reports elapsed seconds only if the document is visible. |
| 16 | <code>        last = now</code> | Moves the reference forward after a tick. Fractional remainder is discarded here, so this is not a precision stopwatch. |
| 17 | <code>      }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 18 | <code>    }, 1000)</code> | Requests callbacks approximately once per second; browsers may delay them. |
| 19 | <code>    document.addEventListener('visibilitychange', onVisibility)</code> | Subscribes to visibility changes for pause/resume reference resetting. |
| 20 | <code>    return () =&gt; {</code> | Begins cleanup so timers/listeners cannot keep running after disabling or unmounting. |
| 21 | <code>      window.clearInterval(timer)</code> | Cancels this interval. |
| 22 | <code>      document.removeEventListener('visibilitychange', onVisibility)</code> | Removes the exact listener function added above. |
| 23 | <code>    }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 24 | <code>  }, [active])</code> | Recreates timing only when active changes; the Effect Event supplies fresh onTick logic separately. |
| 25 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |

## src/utils/formatTime.ts

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>export function formatTime(seconds: number): string {</code> | Exports a typed formatter from numeric seconds to text. |
| 2 | <code>  return &#96;${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}&#96;</code> | Floors division by sixty for minutes; remainder gives seconds. Both become strings padded to at least two digits and joined with a colon. At 65 seconds it returns 01:05; minutes can exceed two digits. |
| 3 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |

## src/components/Fireworks.tsx

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>import { useState, type CSSProperties } from 'react'</code> | Imports lazy state and the inline-style type for custom animation variables. |
| 2 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 3 | <code>const particlesPerBurst = 14</code> | Each burst contains fourteen radial particle spans. |
| 4 | <code>const introDelays = [0, 0.5, 1, 1.5, 2]</code> | Defines five introductory delays in seconds. |
| 5 | <code>const repeatStartDelay = 3.6</code> | Waits 3.6 seconds before repeated bursts begin. |
| 6 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 7 | <code>function shuffleNumbers(numbers: number[]): number[] {</code> | Declares a Fisher–Yates shuffle returning a new number array. |
| 8 | <code>  const shuffled = [...numbers]</code> | Copies input so shuffling cannot change the caller's array. |
| 9 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 10 | <code>  for (let index = shuffled.length - 1; index &gt; 0; index--) {</code> | Iterates backward through all positions except the first. |
| 11 | <code>    const randomIndex = Math.floor(Math.random() * (index + 1))</code> | Chooses a uniform random index from zero through the current index. |
| 12 | <code>    const current = shuffled[index]</code> | Saves the current item before overwriting it. |
| 13 | <code>    shuffled[index] = shuffled[randomIndex]</code> | Moves the randomly selected item into the current position. |
| 14 | <code>    shuffled[randomIndex] = current</code> | Completes the swap using the saved value. |
| 15 | <code>  }</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 16 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 17 | <code>  return shuffled</code> | Returns the shuffled copy. |
| 18 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 19 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 20 | <code>function FireworkBurst({</code> | Begins the helper component for one burst, with destructured props continued below. |
| 21 | <code>  className,</code> | Receives classes identifying animation style and screen position. |
| 22 | <code>  delay,</code> | Receives the starting delay in seconds. |
| 23 | <code>  repeating = false,</code> | Defaults repeating to false for introductory bursts. |
| 24 | <code>}: {</code> | Begins the inline TypeScript props shape after destructuring. |
| 25 | <code>  className: string</code> | Requires a CSS class string. |
| 26 | <code>  delay: number</code> | Requires a numeric animation delay. |
| 27 | <code>  repeating?: boolean</code> | Allows an optional boolean repeat flag. |
| 28 | <code>}) {</code> | Finishes the typed parameter list and opens the component body. |
| 29 | <code>  return (</code> | Begins burst markup. |
| 30 | <code>    &lt;div</code> | Begins the burst wrapper element. |
| 31 | <code>      className={&#96;firework ${className}&#96;}</code> | Combines the common firework class with positional/style classes supplied by the parent. |
| 32 | <code>      style={{ '--burst-delay': &#96;${delay}s&#96; } as CSSProperties}</code> | Converts seconds to a CSS time string and supplies --burst-delay to descendants. |
| 33 | <code>    &gt;</code> | Ends the multiline opening tag. |
| 34 | <code>      {repeating &amp;&amp; &lt;span className="firework-launch" /&gt;}</code> | Includes a rising launch-trail span only for repeating bursts. |
| 35 | <code>      {Array.from({ length: particlesPerBurst }, (_, particle) =&gt; (</code> | Creates one particle per radial position using Array.from. |
| 36 | <code>        &lt;span</code> | Begins a particle span. |
| 37 | <code>          className="firework-particle"</code> | Assigns its shared styling and keyframe animation class. |
| 38 | <code>          key={particle}</code> | Uses the particle's index as its stable key within a fixed-size burst. |
| 39 | <code>          style={{ '--angle': &#96;${particle * (360 / particlesPerBurst)}deg&#96; } as CSSProperties}</code> | Divides the full 360-degree circle equally and sets this particle's --angle CSS variable. |
| 40 | <code>        /&gt;</code> | Self-closes the particle span. |
| 41 | <code>      ))}</code> | Closes the particle map expression. |
| 42 | <code>    &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 43 | <code>  )</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 44 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 45 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 46 | <code>function Fireworks() {</code> | Declares the complete celebration component. |
| 47 | <code>  const [introSpots] = useState(() =&gt;</code> | Creates intro placement state lazily and intentionally omits a setter, preserving one randomized placement throughout this mount. |
| 48 | <code>    shuffleNumbers(Array.from({ length: 7 }, (_, index) =&gt; index + 1)).slice(0, 5),</code> | Creates positions one through seven, shuffles them, and selects five for introductory bursts. |
| 49 | <code>  )</code> | Ends that lazy state initializer. |
| 50 | <code>  const [burstOrder] = useState(() =&gt;</code> | Creates stable randomized timing order for repeating bursts. |
| 51 | <code>    shuffleNumbers(Array.from({ length: 7 }, (_, index) =&gt; index)),</code> | Shuffles indexes zero through six for seven repeat delays. |
| 52 | <code>  )</code> | Ends the second initializer. |
| 53 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 54 | <code>  return (</code> | Begins the complete celebration markup. |
| 55 | <code>    &lt;div className="fireworks" aria-hidden="true"&gt;</code> | Creates the overlay and hides purely decorative effects from assistive technology. |
| 56 | <code>      {introSpots.map((spot, index) =&gt; (</code> | Maps the five intro placements to bursts. |
| 57 | <code>        &lt;FireworkBurst</code> | Begins the introductory child component. |
| 58 | <code>          className={&#96;intro-firework firework-spot-${spot}&#96;}</code> | Selects introductory animation and the randomized positional class. |
| 59 | <code>          delay={introDelays[index]}</code> | Assigns the chronological introductory delay according to list position. |
| 60 | <code>          key={&#96;intro-${spot}&#96;}</code> | Uses the selected position to identify this child stably. |
| 61 | <code>        /&gt;</code> | Self-closes the child component. |
| 62 | <code>      ))}</code> | Ends introductory mapping. |
| 63 | <code>      {burstOrder.map((delay, burst) =&gt; (</code> | Maps randomized delay slots to the seven repeating burst positions. |
| 64 | <code>        &lt;FireworkBurst</code> | Begins a repeating child component. |
| 65 | <code>          className={&#96;firework-${burst + 1} firework-spot-${burst + 1}&#96;}</code> | Uses one-based CSS class names for position and color, based on the child index. |
| 66 | <code>          delay={repeatStartDelay + delay * 0.85}</code> | Staggers repeated bursts by randomized increments of 0.85 seconds after the initial waiting period. |
| 67 | <code>          repeating</code> | Boolean shorthand sets repeating to true. |
| 68 | <code>          key={burst}</code> | Identifies this child with its fixed burst index. |
| 69 | <code>        /&gt;</code> | Self-closes the child component. |
| 70 | <code>      ))}</code> | Ends repeating mapping. |
| 71 | <code>    &lt;/div&gt;</code> | Closes the div element; subsequent elements are siblings or return to the parent. |
| 72 | <code>  )</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 73 | <code>}</code> | Closes the preceding block, object/array, function call, or JSX expression. It introduces no separate operation. |
| 74 | <code> </code> | Blank line separates sections for readability; it performs no work. |
| 75 | <code>export default Fireworks</code> | Exports the celebration component for the shared results dialog. |

## src/components/Dialogs.css

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>/* Instruction dialogs and game results. */</code> | Comment describing this stylesheet section; it is not an active style rule. |
| 2 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 3 | <code>.modal-backdrop {</code> | Starts the rule for .modal-backdrop. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 4 | <code>  position: fixed;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: fixed. |
| 5 | <code>  inset: 0;</code> | Sets top, right, bottom, and left offsets together; zero fills the reference rectangle. Assigned value: 0. |
| 6 | <code>  background: #15241bd1;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: #15241bd1. |
| 7 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 8 | <code>  place-items: center;</code> | Sets both item-alignment axes together; center puts the dot/number in the middle. Assigned value: center. |
| 9 | <code>  padding: 20px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 20px. |
| 10 | <code>  z-index: 10;</code> | Controls stacking priority. Dot spans use a higher level so their circles remain above the SVG wires. Assigned value: 10. |
| 11 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 12 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 13 | <code>.instructions-backdrop {</code> | Starts the rule for .instructions-backdrop. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 14 | <code>  position: fixed;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: fixed. |
| 15 | <code>  inset: 0;</code> | Sets top, right, bottom, and left offsets together; zero fills the reference rectangle. Assigned value: 0. |
| 16 | <code>  width: 100%;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 100%. |
| 17 | <code>  height: 100%;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 100%. |
| 18 | <code>  max-width: none;</code> | Caps growth while permitting the box to shrink on smaller screens. Assigned value: none. |
| 19 | <code>  max-height: none;</code> | Caps growth vertically; dialog content can scroll when combined with overflow auto. Assigned value: none. |
| 20 | <code>  margin: 0;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 0. |
| 21 | <code>  padding: 20px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 20px. |
| 22 | <code>  border: 0;</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 0. |
| 23 | <code>  background: transparent;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: transparent. |
| 24 | <code>  color: var(--ink);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--ink). |
| 25 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 26 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 27 | <code>.instructions-backdrop[open] {</code> | Starts the rule for .instructions-backdrop[open]. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 28 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 29 | <code>  place-items: center;</code> | Sets both item-alignment axes together; center puts the dot/number in the middle. Assigned value: center. |
| 30 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 31 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 32 | <code>.instructions-backdrop::backdrop {</code> | Starts the rule for .instructions-backdrop::backdrop. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 33 | <code>  background: #15241bd1;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: #15241bd1. |
| 34 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 35 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 36 | <code>.puzzle-result-backdrop::backdrop {</code> | Starts the rule for .puzzle-result-backdrop::backdrop. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 37 | <code>  background: rgba(22, 34, 27, 0.72);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: rgba(22, 34, 27, 0.72). |
| 38 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 39 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 40 | <code>.modal {</code> | Starts the rule for .modal. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 41 | <code>  position: relative;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: relative. |
| 42 | <code>  background: var(--surface);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--surface). |
| 43 | <code>  color: var(--ink);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--ink). |
| 44 | <code>  padding: 35px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 35px. |
| 45 | <code>  border-radius: 13px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 13px. |
| 46 | <code>  width: min(100%, 490px);</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: min(100%, 490px). |
| 47 | <code>  max-height: 90vh;</code> | Caps growth vertically; dialog content can scroll when combined with overflow auto. Assigned value: 90vh. |
| 48 | <code>  overflow: auto;</code> | Controls content outside the box: hidden clips rounded board corners; auto allows dialog scrolling. Assigned value: auto. |
| 49 | <code>  box-shadow: 0 30px 80px #0004;</code> | Paints shadows or rings. An inset -1px -1px shadow produces cell-edge grid lines without changing track sizes. Assigned value: 0 30px 80px #0004. |
| 50 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 51 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 52 | <code>.modal-close {</code> | Starts the rule for .modal-close. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 53 | <code>  position: absolute;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: absolute. |
| 54 | <code>  right: 18px;</code> | Positions the box from the right edge of its containing block. Assigned value: 18px. |
| 55 | <code>  top: 14px;</code> | Positions the box vertically relative to its containing block. Assigned value: 14px. |
| 56 | <code>  border: 0;</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 0. |
| 57 | <code>  background: none;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: none. |
| 58 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 59 | <code>  font-size: 28px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 28px. |
| 60 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 61 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 62 | <code>.modal h2 {</code> | Starts the rule for .modal h2. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 63 | <code>  font:</code> | Continues the preceding CSS declaration, including its font-family fallback list. |
| 64 | <code>    700 36px 'Space Grotesk',</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 65 | <code>    sans-serif;</code> | Continues the preceding CSS declaration, including its font-family fallback list. |
| 66 | <code>  letter-spacing: -0.06em;</code> | Adjusts the distance between letter glyphs. Assigned value: -0.06em. |
| 67 | <code>  margin: 8px 0;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 8px 0. |
| 68 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 69 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 70 | <code>.modal &gt; p {</code> | Starts the rule for .modal &gt; p. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 71 | <code>  font-size: 14px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 14px. |
| 72 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 73 | <code>  line-height: 1.6;</code> | Controls line-box height; unitless values multiply the current font size. Assigned value: 1.6. |
| 74 | <code>  margin-bottom: 25px;</code> | Adds spacing after this block. Assigned value: 25px. |
| 75 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 76 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 77 | <code>.instruction {</code> | Starts the rule for .instruction. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 78 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 79 | <code>  gap: 16px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 16px. |
| 80 | <code>  border-top: 1px solid var(--line);</code> | Draws or removes a top separator, used when the level list stacks below the grid. Assigned value: 1px solid var(--line). |
| 81 | <code>  padding: 17px 0;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 17px 0. |
| 82 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 83 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 84 | <code>.instruction &gt; span {</code> | Starts the rule for .instruction &gt; span. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 85 | <code>  color: var(--accent);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--accent). |
| 86 | <code>  font-size: 12px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 12px. |
| 87 | <code>  font-weight: 800;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 800. |
| 88 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 89 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 90 | <code>.instruction strong {</code> | Starts the rule for .instruction strong. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 91 | <code>  font-size: 13px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 13px. |
| 92 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 93 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 94 | <code>.instruction p {</code> | Starts the rule for .instruction p. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 95 | <code>  font-size: 12px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 12px. |
| 96 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 97 | <code>  line-height: 1.5;</code> | Controls line-box height; unitless values multiply the current font size. Assigned value: 1.5. |
| 98 | <code>  margin: 5px 0 0;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 5px 0 0. |
| 99 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 100 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 101 | <code>.modal-play {</code> | Starts the rule for .modal-play. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 102 | <code>  margin-top: 12px;</code> | Adds spacing before this block. Assigned value: 12px. |
| 103 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 104 | <code>  justify-content: space-between;</code> | Aligns the whole group of children on the main/inline axis, such as centering number labels inside level buttons. Assigned value: space-between. |
| 105 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 106 | <code>  width: 100%;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 100%. |
| 107 | <code>  border: 0;</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 0. |
| 108 | <code>  background: var(--ink);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--ink). |
| 109 | <code>  color: var(--surface);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--surface). |
| 110 | <code>  border-radius: 7px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 7px. |
| 111 | <code>  padding: 14px 17px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 14px 17px. |
| 112 | <code>  font-size: 13px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 13px. |
| 113 | <code>  font-weight: 800;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 800. |
| 114 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 115 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 116 | <code>.result-backdrop {</code> | Starts the rule for .result-backdrop. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 117 | <code>  position: fixed;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: fixed. |
| 118 | <code>  inset: 0;</code> | Sets top, right, bottom, and left offsets together; zero fills the reference rectangle. Assigned value: 0. |
| 119 | <code>  z-index: 12;</code> | Controls stacking priority. Dot spans use a higher level so their circles remain above the SVG wires. Assigned value: 12. |
| 120 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 121 | <code>  place-items: center;</code> | Sets both item-alignment axes together; center puts the dot/number in the middle. Assigned value: center. |
| 122 | <code>  padding: 20px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 20px. |
| 123 | <code>  background: rgba(22, 34, 27, 0.72);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: rgba(22, 34, 27, 0.72). |
| 124 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 125 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 126 | <code>.result-dialog {</code> | Starts the rule for .result-dialog. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 127 | <code>  position: relative;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: relative. |
| 128 | <code>  z-index: 1;</code> | Controls stacking priority. Dot spans use a higher level so their circles remain above the SVG wires. Assigned value: 1. |
| 129 | <code>  width: min(100%, 380px);</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: min(100%, 380px). |
| 130 | <code>  padding: 31px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 31px. |
| 131 | <code>  border: 1px solid var(--line);</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 1px solid var(--line). |
| 132 | <code>  border-radius: 16px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 16px. |
| 133 | <code>  background: var(--surface);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--surface). |
| 134 | <code>  color: var(--ink);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--ink). |
| 135 | <code>  box-shadow: 0 24px 70px #101d1640;</code> | Paints shadows or rings. An inset -1px -1px shadow produces cell-edge grid lines without changing track sizes. Assigned value: 0 24px 70px #101d1640. |
| 136 | <code>  text-align: center;</code> | Aligns inline content within its box. Assigned value: center. |
| 137 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 138 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 139 | <code>.result-emblem {</code> | Starts the rule for .result-emblem. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 140 | <code>  width: 60px;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 60px. |
| 141 | <code>  height: 60px;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 60px. |
| 142 | <code>  margin: 0 auto 18px;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 0 auto 18px. |
| 143 | <code>  border-radius: 50%;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 50%. |
| 144 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 145 | <code>  place-items: center;</code> | Sets both item-alignment axes together; center puts the dot/number in the middle. Assigned value: center. |
| 146 | <code>  color: #357256;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #357256. |
| 147 | <code>  background: #e7f3e8;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: #e7f3e8. |
| 148 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 149 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 150 | <code>.result-lost .result-emblem {</code> | Starts the rule for .result-lost .result-emblem. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 151 | <code>  color: #b74f3b;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #b74f3b. |
| 152 | <code>  background: #fff0e9;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: #fff0e9. |
| 153 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 154 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 155 | <code>.result-kicker {</code> | Starts the rule for .result-kicker. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 156 | <code>  color: var(--green);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--green). |
| 157 | <code>  font-size: 10px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 10px. |
| 158 | <code>  font-weight: 800;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 800. |
| 159 | <code>  letter-spacing: 0.18em;</code> | Adjusts the distance between letter glyphs. Assigned value: 0.18em. |
| 160 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 161 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 162 | <code>.result-lost .result-kicker {</code> | Starts the rule for .result-lost .result-kicker. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 163 | <code>  color: var(--accent);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--accent). |
| 164 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 165 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 166 | <code>.result-dialog h2 {</code> | Starts the rule for .result-dialog h2. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 167 | <code>  margin: 8px 0 7px;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 8px 0 7px. |
| 168 | <code>  font:</code> | Continues the preceding CSS declaration, including its font-family fallback list. |
| 169 | <code>    700 32px/1.1 'Space Grotesk',</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 170 | <code>    sans-serif;</code> | Continues the preceding CSS declaration, including its font-family fallback list. |
| 171 | <code>  letter-spacing: -0.06em;</code> | Adjusts the distance between letter glyphs. Assigned value: -0.06em. |
| 172 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 173 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 174 | <code>.result-dialog p {</code> | Starts the rule for .result-dialog p. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 175 | <code>  margin: 0 auto 21px;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 0 auto 21px. |
| 176 | <code>  max-width: 285px;</code> | Caps growth while permitting the box to shrink on smaller screens. Assigned value: 285px. |
| 177 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 178 | <code>  font-size: 13px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 13px. |
| 179 | <code>  line-height: 1.5;</code> | Controls line-box height; unitless values multiply the current font size. Assigned value: 1.5. |
| 180 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 181 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 182 | <code>.result-stats {</code> | Starts the rule for .result-stats. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 183 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 184 | <code>  justify-content: center;</code> | Aligns the whole group of children on the main/inline axis, such as centering number labels inside level buttons. Assigned value: center. |
| 185 | <code>  gap: 0;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 0. |
| 186 | <code>  padding: 16px 0;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 16px 0. |
| 187 | <code>  margin-bottom: 21px;</code> | Adds spacing after this block. Assigned value: 21px. |
| 188 | <code>  border-top: 1px solid var(--line);</code> | Draws or removes a top separator, used when the level list stacks below the grid. Assigned value: 1px solid var(--line). |
| 189 | <code>  border-bottom: 1px solid var(--line);</code> | Draws a lower separator. Assigned value: 1px solid var(--line). |
| 190 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 191 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 192 | <code>.result-stats &gt; div {</code> | Starts the rule for .result-stats &gt; div. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 193 | <code>  flex: 1;</code> | Sets this CSS property for the currently matched selector. Assigned value: 1. |
| 194 | <code>  min-width: 0;</code> | Sets the width floor. Zero lets grid children shrink instead of allowing intrinsic text/content to widen the board. Assigned value: 0. |
| 195 | <code>  padding: 0 6px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 0 6px. |
| 196 | <code>  border-right: 1px solid var(--line);</code> | Draws a right separator such as the dividers between statistics. Assigned value: 1px solid var(--line). |
| 197 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 198 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 199 | <code>.result-stats &gt; div:last-child {</code> | Starts the rule for .result-stats &gt; div:last-child. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 200 | <code>  border: 0;</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 0. |
| 201 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 202 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 203 | <code>.result-stats span {</code> | Starts the rule for .result-stats span. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 204 | <code>  display: block;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: block. |
| 205 | <code>  margin-bottom: 5px;</code> | Adds spacing after this block. Assigned value: 5px. |
| 206 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 207 | <code>  font-size: 9px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 9px. |
| 208 | <code>  font-weight: 800;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 800. |
| 209 | <code>  letter-spacing: 0.13em;</code> | Adjusts the distance between letter glyphs. Assigned value: 0.13em. |
| 210 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 211 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 212 | <code>.result-stats strong {</code> | Starts the rule for .result-stats strong. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 213 | <code>  display: block;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: block. |
| 214 | <code>  font:</code> | Continues the preceding CSS declaration, including its font-family fallback list. |
| 215 | <code>    700 16px/1.2 'Space Grotesk',</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 216 | <code>    sans-serif;</code> | Continues the preceding CSS declaration, including its font-family fallback list. |
| 217 | <code>  letter-spacing: -0.035em;</code> | Adjusts the distance between letter glyphs. Assigned value: -0.035em. |
| 218 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 219 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 220 | <code>.result-primary,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 221 | <code>.result-secondary {</code> | Starts the rule for .result-secondary. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 222 | <code>  width: 100%;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 100%. |
| 223 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 224 | <code>  justify-content: center;</code> | Aligns the whole group of children on the main/inline axis, such as centering number labels inside level buttons. Assigned value: center. |
| 225 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 226 | <code>  gap: 9px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 9px. |
| 227 | <code>  border-radius: 7px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 7px. |
| 228 | <code>  font-size: 13px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 13px. |
| 229 | <code>  font-weight: 800;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 800. |
| 230 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 231 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 232 | <code>.result-primary {</code> | Starts the rule for .result-primary. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 233 | <code>  min-height: 44px;</code> | Sets the height floor. Zero on cells permits equal tracks to control their height rather than intrinsic button contents. Assigned value: 44px. |
| 234 | <code>  border: 0;</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 0. |
| 235 | <code>  background: var(--ink);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--ink). |
| 236 | <code>  color: var(--surface);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--surface). |
| 237 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 238 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 239 | <code>.result-primary:hover {</code> | Starts the rule for .result-primary:hover. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 240 | <code>  background: var(--green);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--green). |
| 241 | <code>  color: var(--surface);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--surface). |
| 242 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 243 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 244 | <code>.result-secondary {</code> | Starts the rule for .result-secondary. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 245 | <code>  min-height: 39px;</code> | Sets the height floor. Zero on cells permits equal tracks to control their height rather than intrinsic button contents. Assigned value: 39px. |
| 246 | <code>  margin-top: 7px;</code> | Adds spacing before this block. Assigned value: 7px. |
| 247 | <code>  border: 0;</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 0. |
| 248 | <code>  background: transparent;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: transparent. |
| 249 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 250 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 251 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 252 | <code>.result-secondary:hover {</code> | Starts the rule for .result-secondary:hover. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 253 | <code>  color: var(--ink);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--ink). |
| 254 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 255 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 256 | <code>@media (max-width: 620px) {</code> | Applies conditional rules based on viewport size or user preferences such as reduced motion. |
| 257 | <code>  .result-dialog {</code> | Starts the rule for .result-dialog. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 258 | <code>      padding: 27px 23px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 27px 23px. |
| 259 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 260 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |

## src/components/Fireworks.css

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>/* Shared victory celebration and animation keyframes. */</code> | Comment describing this stylesheet section; it is not an active style rule. |
| 2 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 3 | <code>.fireworks {</code> | Starts the rule for .fireworks. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 4 | <code>  position: absolute;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: absolute. |
| 5 | <code>  inset: 0;</code> | Sets top, right, bottom, and left offsets together; zero fills the reference rectangle. Assigned value: 0. |
| 6 | <code>  overflow: hidden;</code> | Controls content outside the box: hidden clips rounded board corners; auto allows dialog scrolling. Assigned value: hidden. |
| 7 | <code>  pointer-events: none;</code> | none makes the overlay/dot decoration transparent to hit testing so underlying buttons receive input. Assigned value: none. |
| 8 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 9 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 10 | <code>.firework {</code> | Starts the rule for .firework. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 11 | <code>  position: absolute;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: absolute. |
| 12 | <code>  width: 0;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 0. |
| 13 | <code>  height: 0;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 0. |
| 14 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 15 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 16 | <code>.firework-spot-1 {</code> | Starts the rule for .firework-spot-1. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 17 | <code>  top: calc(50% - 180px);</code> | Positions the box vertically relative to its containing block. Assigned value: calc(50% - 180px). |
| 18 | <code>  left: calc(50% - 235px);</code> | Positions the box horizontally relative to its containing block. Assigned value: calc(50% - 235px). |
| 19 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 20 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 21 | <code>.firework-spot-2 {</code> | Starts the rule for .firework-spot-2. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 22 | <code>  top: calc(50% - 175px);</code> | Positions the box vertically relative to its containing block. Assigned value: calc(50% - 175px). |
| 23 | <code>  left: calc(50% + 235px);</code> | Positions the box horizontally relative to its containing block. Assigned value: calc(50% + 235px). |
| 24 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 25 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 26 | <code>.firework-spot-3 {</code> | Starts the rule for .firework-spot-3. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 27 | <code>  top: calc(50% + 35px);</code> | Positions the box vertically relative to its containing block. Assigned value: calc(50% + 35px). |
| 28 | <code>  left: calc(50% - 250px);</code> | Positions the box horizontally relative to its containing block. Assigned value: calc(50% - 250px). |
| 29 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 30 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 31 | <code>.firework-spot-4 {</code> | Starts the rule for .firework-spot-4. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 32 | <code>  top: calc(50% + 55px);</code> | Positions the box vertically relative to its containing block. Assigned value: calc(50% + 55px). |
| 33 | <code>  left: calc(50% + 245px);</code> | Positions the box horizontally relative to its containing block. Assigned value: calc(50% + 245px). |
| 34 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 35 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 36 | <code>.firework-spot-5 {</code> | Starts the rule for .firework-spot-5. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 37 | <code>  top: calc(50% + 220px);</code> | Positions the box vertically relative to its containing block. Assigned value: calc(50% + 220px). |
| 38 | <code>  left: calc(50% - 180px);</code> | Positions the box horizontally relative to its containing block. Assigned value: calc(50% - 180px). |
| 39 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 40 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 41 | <code>.firework-spot-6 {</code> | Starts the rule for .firework-spot-6. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 42 | <code>  top: calc(50% + 210px);</code> | Positions the box vertically relative to its containing block. Assigned value: calc(50% + 210px). |
| 43 | <code>  left: calc(50% + 190px);</code> | Positions the box horizontally relative to its containing block. Assigned value: calc(50% + 190px). |
| 44 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 45 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 46 | <code>.firework-spot-7 {</code> | Starts the rule for .firework-spot-7. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 47 | <code>  top: calc(50% - 255px);</code> | Positions the box vertically relative to its containing block. Assigned value: calc(50% - 255px). |
| 48 | <code>  left: 50%;</code> | Positions the box horizontally relative to its containing block. Assigned value: 50%. |
| 49 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 50 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 51 | <code>.firework-1 {</code> | Starts the rule for .firework-1. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 52 | <code>  color: #ffd377;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #ffd377. |
| 53 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 54 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 55 | <code>.firework-2 {</code> | Starts the rule for .firework-2. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 56 | <code>  color: #ff8965;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #ff8965. |
| 57 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 58 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 59 | <code>.firework-3 {</code> | Starts the rule for .firework-3. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 60 | <code>  color: #aee2bd;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #aee2bd. |
| 61 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 62 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 63 | <code>.firework-4 {</code> | Starts the rule for .firework-4. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 64 | <code>  color: #a7d8f1;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #a7d8f1. |
| 65 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 66 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 67 | <code>.firework-5 {</code> | Starts the rule for .firework-5. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 68 | <code>  color: #cab4f5;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #cab4f5. |
| 69 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 70 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 71 | <code>.firework-6 {</code> | Starts the rule for .firework-6. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 72 | <code>  color: #f4a9d4;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #f4a9d4. |
| 73 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 74 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 75 | <code>.firework-7 {</code> | Starts the rule for .firework-7. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 76 | <code>  color: #81dfd5;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #81dfd5. |
| 77 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 78 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 79 | <code>.firework-launch {</code> | Starts the rule for .firework-launch. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 80 | <code>  position: absolute;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: absolute. |
| 81 | <code>  top: -9px;</code> | Positions the box vertically relative to its containing block. Assigned value: -9px. |
| 82 | <code>  left: -2px;</code> | Positions the box horizontally relative to its containing block. Assigned value: -2px. |
| 83 | <code>  width: 4px;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 4px. |
| 84 | <code>  height: 18px;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 18px. |
| 85 | <code>  border-radius: 4px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 4px. |
| 86 | <code>  background: currentColor;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: currentColor. |
| 87 | <code>  box-shadow: 0 0 12px currentColor, 0 15px 18px currentColor;</code> | Paints shadows or rings. An inset -1px -1px shadow produces cell-edge grid lines without changing track sizes. Assigned value: 0 0 12px currentColor, 0 15px 18px currentColor. |
| 88 | <code>  opacity: 0;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 0. |
| 89 | <code>  animation: firework-launch 6s ease-out var(--burst-delay) infinite both;</code> | Names keyframes and supplies duration, easing, delay, repetition, and fill behavior. --burst-delay staggers each burst. Assigned value: firework-launch 6s ease-out var(--burst-delay) infinite both. |
| 90 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 91 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 92 | <code>.firework-particle {</code> | Starts the rule for .firework-particle. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 93 | <code>  position: absolute;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: absolute. |
| 94 | <code>  width: 6px;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 6px. |
| 95 | <code>  height: 15px;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 15px. |
| 96 | <code>  border-radius: 6px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 6px. |
| 97 | <code>  background: currentColor;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: currentColor. |
| 98 | <code>  box-shadow: 0 0 8px currentColor;</code> | Paints shadows or rings. An inset -1px -1px shadow produces cell-edge grid lines without changing track sizes. Assigned value: 0 0 8px currentColor. |
| 99 | <code>  opacity: 0;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 0. |
| 100 | <code>  animation: firework-pop 6s ease-out var(--burst-delay) infinite both;</code> | Names keyframes and supplies duration, easing, delay, repetition, and fill behavior. --burst-delay staggers each burst. Assigned value: firework-pop 6s ease-out var(--burst-delay) infinite both. |
| 101 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 102 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 103 | <code>.firework-particle:nth-child(2n) {</code> | Starts the rule for .firework-particle:nth-child(2n). Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 104 | <code>  width: 8px;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 8px. |
| 105 | <code>  height: 8px;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 8px. |
| 106 | <code>  border-radius: 50%;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 50%. |
| 107 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 108 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 109 | <code>.intro-firework .firework-particle {</code> | Starts the rule for .intro-firework .firework-particle. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 110 | <code>  color: #ffd377;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #ffd377. |
| 111 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 112 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 113 | <code>.intro-firework .firework-particle:nth-child(3n) {</code> | Starts the rule for .intro-firework .firework-particle:nth-child(3n). Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 114 | <code>  color: #ff8965;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #ff8965. |
| 115 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 116 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 117 | <code>.intro-firework .firework-particle:nth-child(3n + 2) {</code> | Starts the rule for .intro-firework .firework-particle:nth-child(3n + 2). Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 118 | <code>  color: #b9e2b1;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #b9e2b1. |
| 119 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 120 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 121 | <code>.intro-firework .firework-particle:nth-child(4n) {</code> | Starts the rule for .intro-firework .firework-particle:nth-child(4n). Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 122 | <code>  color: #a7d8f1;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #a7d8f1. |
| 123 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 124 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 125 | <code>.intro-firework .firework-particle {</code> | Starts the rule for .intro-firework .firework-particle. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 126 | <code>  animation: intro-firework-pop 1.5s ease-out var(--burst-delay) both;</code> | Names keyframes and supplies duration, easing, delay, repetition, and fill behavior. --burst-delay staggers each burst. Assigned value: intro-firework-pop 1.5s ease-out var(--burst-delay) both. |
| 127 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 128 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 129 | <code>@keyframes intro-firework-pop {</code> | Defines the named animation sequence; the percentage blocks specify intermediate particle/trail states. |
| 130 | <code>  0% {</code> | Opens an animation phase at the listed percentage of its duration. |
| 131 | <code>    opacity: 0;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 0. |
| 132 | <code>    transform: rotate(var(--angle)) translateY(0) scale(0.2);</code> | Rotates each particle to its radial angle, translates it outward, and scales it through the explosion. Assigned value: rotate(var(--angle)) translateY(0) scale(0.2). |
| 133 | <code>  }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 134 | <code>  20% {</code> | Opens an animation phase at the listed percentage of its duration. |
| 135 | <code>    opacity: 1;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 1. |
| 136 | <code>    transform: rotate(var(--angle)) translateY(-22px) scale(1.1);</code> | Rotates each particle to its radial angle, translates it outward, and scales it through the explosion. Assigned value: rotate(var(--angle)) translateY(-22px) scale(1.1). |
| 137 | <code>  }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 138 | <code>  70% {</code> | Opens an animation phase at the listed percentage of its duration. |
| 139 | <code>    opacity: 0.95;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 0.95. |
| 140 | <code>    transform: rotate(var(--angle)) translateY(-78px) scale(0.85);</code> | Rotates each particle to its radial angle, translates it outward, and scales it through the explosion. Assigned value: rotate(var(--angle)) translateY(-78px) scale(0.85). |
| 141 | <code>  }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 142 | <code>  100% {</code> | Opens an animation phase at the listed percentage of its duration. |
| 143 | <code>    opacity: 0;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 0. |
| 144 | <code>    transform: rotate(var(--angle)) translateY(-100px) scale(0.45);</code> | Rotates each particle to its radial angle, translates it outward, and scales it through the explosion. Assigned value: rotate(var(--angle)) translateY(-100px) scale(0.45). |
| 145 | <code>  }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 146 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 147 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 148 | <code>@keyframes firework-launch {</code> | Defines the named animation sequence; the percentage blocks specify intermediate particle/trail states. |
| 149 | <code>  0% {</code> | Opens an animation phase at the listed percentage of its duration. |
| 150 | <code>    opacity: 0;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 0. |
| 151 | <code>    transform: translateY(170px);</code> | Rotates each particle to its radial angle, translates it outward, and scales it through the explosion. Assigned value: translateY(170px). |
| 152 | <code>  }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 153 | <code>  2% {</code> | Opens an animation phase at the listed percentage of its duration. |
| 154 | <code>    opacity: 1;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 1. |
| 155 | <code>  }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 156 | <code>  12% {</code> | Opens an animation phase at the listed percentage of its duration. |
| 157 | <code>    opacity: 1;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 1. |
| 158 | <code>    transform: translateY(0);</code> | Rotates each particle to its radial angle, translates it outward, and scales it through the explosion. Assigned value: translateY(0). |
| 159 | <code>  }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 160 | <code>  14%,</code> | Continues a list of animation percentages sharing the next declaration block. |
| 161 | <code>  100% {</code> | Opens an animation phase at the listed percentage of its duration. |
| 162 | <code>    opacity: 0;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 0. |
| 163 | <code>    transform: translateY(0);</code> | Rotates each particle to its radial angle, translates it outward, and scales it through the explosion. Assigned value: translateY(0). |
| 164 | <code>  }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 165 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 166 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 167 | <code>@keyframes firework-pop {</code> | Defines the named animation sequence; the percentage blocks specify intermediate particle/trail states. |
| 168 | <code>  0%,</code> | Continues a list of animation percentages sharing the next declaration block. |
| 169 | <code>  12% {</code> | Opens an animation phase at the listed percentage of its duration. |
| 170 | <code>    opacity: 0;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 0. |
| 171 | <code>    transform: rotate(var(--angle)) translateY(0) scale(0.2);</code> | Rotates each particle to its radial angle, translates it outward, and scales it through the explosion. Assigned value: rotate(var(--angle)) translateY(0) scale(0.2). |
| 172 | <code>  }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 173 | <code>  16% {</code> | Opens an animation phase at the listed percentage of its duration. |
| 174 | <code>    opacity: 1;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 1. |
| 175 | <code>    transform: rotate(var(--angle)) translateY(-22px) scale(1.1);</code> | Rotates each particle to its radial angle, translates it outward, and scales it through the explosion. Assigned value: rotate(var(--angle)) translateY(-22px) scale(1.1). |
| 176 | <code>  }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 177 | <code>  23% {</code> | Opens an animation phase at the listed percentage of its duration. |
| 178 | <code>    opacity: 0.95;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 0.95. |
| 179 | <code>    transform: rotate(var(--angle)) translateY(-78px) scale(0.85);</code> | Rotates each particle to its radial angle, translates it outward, and scales it through the explosion. Assigned value: rotate(var(--angle)) translateY(-78px) scale(0.85). |
| 180 | <code>  }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 181 | <code>  28%,</code> | Continues a list of animation percentages sharing the next declaration block. |
| 182 | <code>  100% {</code> | Opens an animation phase at the listed percentage of its duration. |
| 183 | <code>    opacity: 0;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 0. |
| 184 | <code>    transform: rotate(var(--angle)) translateY(-100px) scale(0.45);</code> | Rotates each particle to its radial angle, translates it outward, and scales it through the explosion. Assigned value: rotate(var(--angle)) translateY(-100px) scale(0.45). |
| 185 | <code>  }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 186 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 187 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 188 | <code>@media (max-width: 620px) {</code> | Applies conditional rules based on viewport size or user preferences such as reduced motion. |
| 189 | <code>  .firework-spot-1,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 190 | <code>  .firework-spot-3 {</code> | Starts the rule for .firework-spot-3. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 191 | <code>      left: 8%;</code> | Positions the box horizontally relative to its containing block. Assigned value: 8%. |
| 192 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 193 | <code>  .firework-spot-2,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 194 | <code>  .firework-spot-4 {</code> | Starts the rule for .firework-spot-4. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 195 | <code>      left: 92%;</code> | Positions the box horizontally relative to its containing block. Assigned value: 92%. |
| 196 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 197 | <code>  .firework-spot-5 {</code> | Starts the rule for .firework-spot-5. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 198 | <code>      left: 16%;</code> | Positions the box horizontally relative to its containing block. Assigned value: 16%. |
| 199 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 200 | <code>  .firework-spot-6 {</code> | Starts the rule for .firework-spot-6. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 201 | <code>      left: 84%;</code> | Positions the box horizontally relative to its containing block. Assigned value: 84%. |
| 202 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 203 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |

## src/components/GameList.css

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>/* Game collection navigation. */</code> | Comment describing this stylesheet section; it is not an active style rule. |
| 2 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 3 | <code>.game-list {</code> | Starts the rule for .game-list. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 4 | <code>  border: 1px solid var(--line);</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 1px solid var(--line). |
| 5 | <code>  border-radius: 10px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 10px. |
| 6 | <code>  background: var(--surface);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--surface). |
| 7 | <code>  padding: 21px 19px 19px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 21px 19px 19px. |
| 8 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 9 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 10 | <code>.sidebar .game-list h3 {</code> | Starts the rule for .sidebar .game-list h3. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 11 | <code>  margin: 8px 0 15px;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 8px 0 15px. |
| 12 | <code>  font-size: 21px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 21px. |
| 13 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 14 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 15 | <code>.game-list-items {</code> | Starts the rule for .game-list-items. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 16 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 17 | <code>  gap: 7px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 7px. |
| 18 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 19 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 20 | <code>.sidebar .game-list button {</code> | Starts the rule for .sidebar .game-list button. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 21 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 22 | <code>  grid-template-columns: 24px 1fr 18px;</code> | Defines explicit column tracks. repeat makes equal tracks; minmax(0, 1fr) allows a track to shrink below intrinsic content width. Assigned value: 24px 1fr 18px. |
| 23 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 24 | <code>  gap: 7px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 7px. |
| 25 | <code>  width: 100%;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 100%. |
| 26 | <code>  margin: 0;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 0. |
| 27 | <code>  padding: 12px 10px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 12px 10px. |
| 28 | <code>  border: 1px solid var(--line);</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 1px solid var(--line). |
| 29 | <code>  border-radius: 7px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 7px. |
| 30 | <code>  background: var(--surface);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--surface). |
| 31 | <code>  color: var(--ink);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--ink). |
| 32 | <code>  text-align: left;</code> | Aligns inline content within its box. Assigned value: left. |
| 33 | <code>  font-size: 11px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 11px. |
| 34 | <code>  font-weight: 800;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 800. |
| 35 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 36 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 37 | <code>.sidebar .game-list button:hover {</code> | Starts the rule for .sidebar .game-list button:hover. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 38 | <code>  border-color: var(--green);</code> | Changes only border color, leaving width and style intact. Assigned value: var(--green). |
| 39 | <code>  background: var(--soft);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--soft). |
| 40 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 41 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 42 | <code>.sidebar .game-list button.active {</code> | Starts the rule for .sidebar .game-list button.active. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 43 | <code>  border-color: var(--green);</code> | Changes only border color, leaving width and style intact. Assigned value: var(--green). |
| 44 | <code>  background: var(--soft);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--soft). |
| 45 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 46 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 47 | <code>.game-list-number {</code> | Starts the rule for .game-list-number. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 48 | <code>  color: var(--accent);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--accent). |
| 49 | <code>  font-size: 10px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 10px. |
| 50 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 51 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 52 | <code>.game-list-arrow {</code> | Starts the rule for .game-list-arrow. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 53 | <code>  justify-self: end;</code> | Aligns this one grid item within its assigned cell. Assigned value: end. |
| 54 | <code>  color: var(--green);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--green). |
| 55 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |

## src/styles/theme.css

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>/* Theme tokens, shared label typography, and reduced-motion preferences. */</code> | Comment describing this stylesheet section; it is not an active style rule. |
| 2 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 3 | <code>.app-shell {</code> | Starts the rule for .app-shell. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 4 | <code>  --ink: #222925;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #222925. |
| 5 | <code>  --muted: #7b827d;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #7b827d. |
| 6 | <code>  --line: #e4e7df;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #e4e7df. |
| 7 | <code>  --surface: #fff;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #fff. |
| 8 | <code>  --ground: #f8f8f4;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #f8f8f4. |
| 9 | <code>  --soft: #f2f3ed;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #f2f3ed. |
| 10 | <code>  --accent: #f16b4c;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #f16b4c. |
| 11 | <code>  --green: #46735e;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #46735e. |
| 12 | <code>  --board: #edf1e9;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #edf1e9. |
| 13 | <code>  min-height: 100vh;</code> | Sets the height floor. Zero on cells permits equal tracks to control their height rather than intrinsic button contents. Assigned value: 100vh. |
| 14 | <code>  background: var(--ground);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--ground). |
| 15 | <code>  color: var(--ink);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--ink). |
| 16 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 17 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 18 | <code>.app-shell.dark {</code> | Starts the rule for .app-shell.dark. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 19 | <code>  --ink: #eef3ed;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #eef3ed. |
| 20 | <code>  --muted: #aab8af;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #aab8af. |
| 21 | <code>  --line: #36433c;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #36433c. |
| 22 | <code>  --surface: #25332b;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #25332b. |
| 23 | <code>  --ground: #1b2821;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #1b2821. |
| 24 | <code>  --soft: #2c3b32;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #2c3b32. |
| 25 | <code>  --accent: #ff8c68;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #ff8c68. |
| 26 | <code>  --green: #a5c9aa;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #a5c9aa. |
| 27 | <code>  --board: #314238;</code> | Defines an inheritable theme custom property consumed through var(...). Assigned value: #314238. |
| 28 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 29 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 30 | <code>.header-edition,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 31 | <code>.card-kicker,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 32 | <code>.stat-label,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 33 | <code>.board-meta,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 34 | <code>.aside-kicker,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 35 | <code>.how-strip,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 36 | <code>.mode-button,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 37 | <code>footer {</code> | Starts the rule for footer. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 38 | <code>  font-size: 10px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 10px. |
| 39 | <code>  letter-spacing: 0.15em;</code> | Adjusts the distance between letter glyphs. Assigned value: 0.15em. |
| 40 | <code>  font-weight: 800;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 800. |
| 41 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 42 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 43 | <code>@media (prefers-reduced-motion: reduce) {</code> | Applies conditional rules based on viewport size or user preferences such as reduced motion. |
| 44 | <code>  *,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 45 | <code>  *:before,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 46 | <code>  *:after {</code> | Starts the rule for *:after. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 47 | <code>      scroll-behavior: auto !important;</code> | Chooses animated versus immediate scrolling for page anchors. Assigned value: auto !important. |
| 48 | <code>      transition: none !important;</code> | Sets this CSS property for the currently matched selector. Assigned value: none !important. |
| 49 | <code>      animation: none !important;</code> | Names keyframes and supplies duration, easing, delay, repetition, and fill behavior. --burst-delay staggers each burst. Assigned value: none !important. |
| 50 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 51 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |

## src/styles/game-layout.css

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>/* Shared game layout, cards, controls, status, and sidebar. */</code> | Comment describing this stylesheet section; it is not an active style rule. |
| 2 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 3 | <code>.game-layout {</code> | Starts the rule for .game-layout. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 4 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 5 | <code>  grid-template-columns: minmax(0, 1fr) 262px;</code> | Defines explicit column tracks. repeat makes equal tracks; minmax(0, 1fr) allows a track to shrink below intrinsic content width. Assigned value: minmax(0, 1fr) 262px. |
| 6 | <code>  gap: 25px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 25px. |
| 7 | <code>  align-items: start;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: start. |
| 8 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 9 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 10 | <code>.game-column {</code> | Starts the rule for .game-column. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 11 | <code>  min-width: 0;</code> | Sets the width floor. Zero lets grid children shrink instead of allowing intrinsic text/content to widen the board. Assigned value: 0. |
| 12 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 13 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 14 | <code>.mode-bar {</code> | Starts the rule for .mode-bar. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 15 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 16 | <code>  grid-template-columns: repeat(3, minmax(0, 1fr));</code> | Defines explicit column tracks. repeat makes equal tracks; minmax(0, 1fr) allows a track to shrink below intrinsic content width. Assigned value: repeat(3, minmax(0, 1fr)). |
| 17 | <code>  height: 44px;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 44px. |
| 18 | <code>  gap: 6px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 6px. |
| 19 | <code>  margin-bottom: 15px;</code> | Adds spacing after this block. Assigned value: 15px. |
| 20 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 21 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 22 | <code>.mode-button {</code> | Starts the rule for .mode-button. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 23 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 24 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 25 | <code>  justify-content: center;</code> | Aligns the whole group of children on the main/inline axis, such as centering number labels inside level buttons. Assigned value: center. |
| 26 | <code>  gap: 5px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 5px. |
| 27 | <code>  white-space: nowrap;</code> | Controls wrapping, keeping short control labels or visually hidden text on one line. Assigned value: nowrap. |
| 28 | <code>  background: transparent;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: transparent. |
| 29 | <code>  border: 1px solid transparent;</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 1px solid transparent. |
| 30 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 31 | <code>  padding: 11px 17px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 11px 17px. |
| 32 | <code>  border-radius: 7px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 7px. |
| 33 | <code>  letter-spacing: 0.04em;</code> | Adjusts the distance between letter glyphs. Assigned value: 0.04em. |
| 34 | <code>  font-size: 12px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 12px. |
| 35 | <code>  text-transform: none;</code> | Changes case for display without modifying the source string. Assigned value: none. |
| 36 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 37 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 38 | <code>.mode-button:hover {</code> | Starts the rule for .mode-button:hover. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 39 | <code>  background: var(--soft);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--soft). |
| 40 | <code>  color: var(--ink);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--ink). |
| 41 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 42 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 43 | <code>.mode-button.active {</code> | Starts the rule for .mode-button.active. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 44 | <code>  background: var(--ink);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--ink). |
| 45 | <code>  color: var(--surface);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--surface). |
| 46 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 47 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 48 | <code>.game-card {</code> | Starts the rule for .game-card. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 49 | <code>  background: var(--surface);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--surface). |
| 50 | <code>  border: 1px solid var(--line);</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 1px solid var(--line). |
| 51 | <code>  border-radius: 13px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 13px. |
| 52 | <code>  box-shadow: 0 15px 40px #202c1c0a;</code> | Paints shadows or rings. An inset -1px -1px shadow produces cell-edge grid lines without changing track sizes. Assigned value: 0 15px 40px #202c1c0a. |
| 53 | <code>  overflow: hidden;</code> | Controls content outside the box: hidden clips rounded board corners; auto allows dialog scrolling. Assigned value: hidden. |
| 54 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 55 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 56 | <code>.game-card-top {</code> | Starts the rule for .game-card-top. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 57 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 58 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 59 | <code>  justify-content: space-between;</code> | Aligns the whole group of children on the main/inline axis, such as centering number labels inside level buttons. Assigned value: space-between. |
| 60 | <code>  gap: 16px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 16px. |
| 61 | <code>  padding: 27px 29px 24px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 27px 29px 24px. |
| 62 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 63 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 64 | <code>.card-kicker {</code> | Starts the rule for .card-kicker. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 65 | <code>  color: var(--green);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--green). |
| 66 | <code>  font-size: 9px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 9px. |
| 67 | <code>  letter-spacing: 0.17em;</code> | Adjusts the distance between letter glyphs. Assigned value: 0.17em. |
| 68 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 69 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 70 | <code>.game-card h2 {</code> | Starts the rule for .game-card h2. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 71 | <code>  font-family: 'Space Grotesk', sans-serif;</code> | Selects preferred typefaces with fallback fonts. Assigned value: 'Space Grotesk', sans-serif. |
| 72 | <code>  font-size: 27px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 27px. |
| 73 | <code>  letter-spacing: -0.055em;</code> | Adjusts the distance between letter glyphs. Assigned value: -0.055em. |
| 74 | <code>  line-height: 1.1;</code> | Controls line-box height; unitless values multiply the current font size. Assigned value: 1.1. |
| 75 | <code>  margin: 7px 0 0;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 7px 0 0. |
| 76 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 77 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 78 | <code>.new-game {</code> | Starts the rule for .new-game. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 79 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 80 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 81 | <code>  gap: 8px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 8px. |
| 82 | <code>  border: 1px solid var(--line);</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 1px solid var(--line). |
| 83 | <code>  background: var(--surface);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--surface). |
| 84 | <code>  color: var(--ink);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--ink). |
| 85 | <code>  padding: 10px 13px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 10px 13px. |
| 86 | <code>  border-radius: 7px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 7px. |
| 87 | <code>  font-size: 12px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 12px. |
| 88 | <code>  font-weight: 800;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 800. |
| 89 | <code>  white-space: nowrap;</code> | Controls wrapping, keeping short control labels or visually hidden text on one line. Assigned value: nowrap. |
| 90 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 91 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 92 | <code>.new-game:hover {</code> | Starts the rule for .new-game:hover. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 93 | <code>  border-color: var(--accent);</code> | Changes only border color, leaving width and style intact. Assigned value: var(--accent). |
| 94 | <code>  color: var(--accent);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--accent). |
| 95 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 96 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 97 | <code>.stats-row {</code> | Starts the rule for .stats-row. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 98 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 99 | <code>  grid-template-columns: repeat(3, 1fr);</code> | Defines explicit column tracks. repeat makes equal tracks; minmax(0, 1fr) allows a track to shrink below intrinsic content width. Assigned value: repeat(3, 1fr). |
| 100 | <code>  margin: 0 29px 22px;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 0 29px 22px. |
| 101 | <code>  background: var(--soft);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--soft). |
| 102 | <code>  border-radius: 8px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 8px. |
| 103 | <code>  padding: 17px 0;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 17px 0. |
| 104 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 105 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 106 | <code>.stat {</code> | Starts the rule for .stat. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 107 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 108 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 109 | <code>  justify-content: center;</code> | Aligns the whole group of children on the main/inline axis, such as centering number labels inside level buttons. Assigned value: center. |
| 110 | <code>  gap: 11px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 11px. |
| 111 | <code>  border-right: 1px solid var(--line);</code> | Draws a right separator such as the dividers between statistics. Assigned value: 1px solid var(--line). |
| 112 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 113 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 114 | <code>.stat:last-child {</code> | Starts the rule for .stat:last-child. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 115 | <code>  border: 0;</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 0. |
| 116 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 117 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 118 | <code>.stat-icon {</code> | Starts the rule for .stat-icon. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 119 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 120 | <code>  place-items: center;</code> | Sets both item-alignment axes together; center puts the dot/number in the middle. Assigned value: center. |
| 121 | <code>  color: var(--green);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--green). |
| 122 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 123 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 124 | <code>.stat-label {</code> | Starts the rule for .stat-label. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 125 | <code>  display: block;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: block. |
| 126 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 127 | <code>  font-size: 8px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 8px. |
| 128 | <code>  letter-spacing: 0.13em;</code> | Adjusts the distance between letter glyphs. Assigned value: 0.13em. |
| 129 | <code>  margin-bottom: 2px;</code> | Adds spacing after this block. Assigned value: 2px. |
| 130 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 131 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 132 | <code>.stat strong {</code> | Starts the rule for .stat strong. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 133 | <code>  font:</code> | Continues the preceding CSS declaration, including its font-family fallback list. |
| 134 | <code>    700 22px/1 'Space Grotesk',</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 135 | <code>    sans-serif;</code> | Continues the preceding CSS declaration, including its font-family fallback list. |
| 136 | <code>  letter-spacing: -0.06em;</code> | Adjusts the distance between letter glyphs. Assigned value: -0.06em. |
| 137 | <code>  font-variant-numeric: tabular-nums;</code> | Chooses numeric glyph behavior; tabular-nums prevents the timer from changing width as digits change. Assigned value: tabular-nums. |
| 138 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 139 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 140 | <code>.board-meta {</code> | Starts the rule for .board-meta. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 141 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 142 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 143 | <code>  justify-content: space-between;</code> | Aligns the whole group of children on the main/inline axis, such as centering number labels inside level buttons. Assigned value: space-between. |
| 144 | <code>  gap: 10px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 10px. |
| 145 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 146 | <code>  letter-spacing: 0.1em;</code> | Adjusts the distance between letter glyphs. Assigned value: 0.1em. |
| 147 | <code>  font-size: 9px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 9px. |
| 148 | <code>  margin-bottom: 10px;</code> | Adds spacing after this block. Assigned value: 10px. |
| 149 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 150 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 151 | <code>.board-meta &gt; span:first-child {</code> | Starts the rule for .board-meta &gt; span:first-child. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 152 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 153 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 154 | <code>  gap: 7px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 7px. |
| 155 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 156 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 157 | <code>.status-pulse {</code> | Starts the rule for .status-pulse. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 158 | <code>  display: inline-block;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: inline-block. |
| 159 | <code>  width: 7px;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 7px. |
| 160 | <code>  height: 7px;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 7px. |
| 161 | <code>  background: #95aa89;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: #95aa89. |
| 162 | <code>  border-radius: 50%;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 50%. |
| 163 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 164 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 165 | <code>.status-pulse.playing {</code> | Starts the rule for .status-pulse.playing. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 166 | <code>  background: var(--accent);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--accent). |
| 167 | <code>  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 16%, transparent);</code> | Paints shadows or rings. An inset -1px -1px shadow produces cell-edge grid lines without changing track sizes. Assigned value: 0 0 0 3px color-mix(in srgb, var(--accent) 16%, transparent). |
| 168 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 169 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 170 | <code>.status-pulse.won {</code> | Starts the rule for .status-pulse.won. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 171 | <code>  background: #5caa77;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: #5caa77. |
| 172 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 173 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 174 | <code>.status-pulse.lost {</code> | Starts the rule for .status-pulse.lost. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 175 | <code>  background: var(--accent);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--accent). |
| 176 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 177 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 178 | <code>.control-button {</code> | Starts the rule for .control-button. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 179 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 180 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 181 | <code>  gap: 8px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 8px. |
| 182 | <code>  background: none;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: none. |
| 183 | <code>  border: 0;</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 0. |
| 184 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 185 | <code>  font-size: 12px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 12px. |
| 186 | <code>  font-weight: 700;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 700. |
| 187 | <code>  padding: 5px 0;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 5px 0. |
| 188 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 189 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 190 | <code>.control-button:hover,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 191 | <code>.control-button.selected {</code> | Starts the rule for .control-button.selected. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 192 | <code>  color: var(--accent);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--accent). |
| 193 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 194 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 195 | <code>.control-button:disabled {</code> | Starts the rule for .control-button:disabled. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 196 | <code>  opacity: 0.4;</code> | Sets transparency; reduced opacity visually distinguishes disabled controls or fading particles. Assigned value: 0.4. |
| 197 | <code>  cursor: not-allowed;</code> | Chooses the pointer shape, distinguishing interactive controls from disabled controls. Assigned value: not-allowed. |
| 198 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 199 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 200 | <code>.sidebar {</code> | Starts the rule for .sidebar. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 201 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 202 | <code>  gap: 17px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 17px. |
| 203 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 204 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 205 | <code>@media (min-width: 901px) {</code> | Applies conditional rules based on viewport size or user preferences such as reduced motion. |
| 206 | <code>  .game-layout {</code> | Starts the rule for .game-layout. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 207 | <code>      grid-template-rows: auto auto;</code> | Defines row tracks; for Color Link, equal 1fr rows match equal-width columns instead of letting dot contents determine row heights. Assigned value: auto auto. |
| 208 | <code>      row-gap: 0;</code> | Sets this CSS property for the currently matched selector. Assigned value: 0. |
| 209 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 210 | <code>  .game-layout &gt; :first-child {</code> | Starts the rule for .game-layout &gt; :first-child. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 211 | <code>      display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 212 | <code>      grid-column: 1;</code> | Places the element in a particular parent-grid column. Assigned value: 1. |
| 213 | <code>      grid-row: 1 / span 2;</code> | Places the element in a particular parent-grid row or row span. Assigned value: 1 / span 2. |
| 214 | <code>      grid-template-rows: subgrid;</code> | Defines row tracks; for Color Link, equal 1fr rows match equal-width columns instead of letting dot contents determine row heights. Assigned value: subgrid. |
| 215 | <code>      align-items: start;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: start. |
| 216 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 217 | <code>  .game-layout &gt; .sidebar {</code> | Starts the rule for .game-layout &gt; .sidebar. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 218 | <code>      grid-column: 2;</code> | Places the element in a particular parent-grid column. Assigned value: 2. |
| 219 | <code>      grid-row: 2;</code> | Places the element in a particular parent-grid row or row span. Assigned value: 2. |
| 220 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 221 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 222 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 223 | <code>.tip-card {</code> | Starts the rule for .tip-card. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 224 | <code>  border-radius: 10px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 10px. |
| 225 | <code>  padding: 24px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 24px. |
| 226 | <code>  overflow: hidden;</code> | Controls content outside the box: hidden clips rounded board corners; auto allows dialog scrolling. Assigned value: hidden. |
| 227 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 228 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 229 | <code>.tip-card {</code> | Starts the rule for .tip-card. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 230 | <code>  position: relative;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: relative. |
| 231 | <code>  background: #e8eee5;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: #e8eee5. |
| 232 | <code>  min-height: 243px;</code> | Sets the height floor. Zero on cells permits equal tracks to control their height rather than intrinsic button contents. Assigned value: 243px. |
| 233 | <code>  color: #24392c;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #24392c. |
| 234 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 235 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 236 | <code>.tip-icon {</code> | Starts the rule for .tip-icon. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 237 | <code>  position: absolute;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: absolute. |
| 238 | <code>  right: 17px;</code> | Positions the box from the right edge of its containing block. Assigned value: 17px. |
| 239 | <code>  top: 12px;</code> | Positions the box vertically relative to its containing block. Assigned value: 12px. |
| 240 | <code>  font-size: 52px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 52px. |
| 241 | <code>  color: #b2c7b2;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #b2c7b2. |
| 242 | <code>  font-weight: 400;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 400. |
| 243 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 244 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 245 | <code>.aside-kicker {</code> | Starts the rule for .aside-kicker. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 246 | <code>  display: block;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: block. |
| 247 | <code>  font-size: 9px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 9px. |
| 248 | <code>  letter-spacing: 0.16em;</code> | Adjusts the distance between letter glyphs. Assigned value: 0.16em. |
| 249 | <code>  color: #6d8c74;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #6d8c74. |
| 250 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 251 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 252 | <code>.sidebar h3 {</code> | Starts the rule for .sidebar h3. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 253 | <code>  font:</code> | Continues the preceding CSS declaration, including its font-family fallback list. |
| 254 | <code>    700 26px/1.1 'Space Grotesk',</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 255 | <code>    sans-serif;</code> | Continues the preceding CSS declaration, including its font-family fallback list. |
| 256 | <code>  letter-spacing: -0.055em;</code> | Adjusts the distance between letter glyphs. Assigned value: -0.055em. |
| 257 | <code>  margin: 13px 0 10px;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 13px 0 10px. |
| 258 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 259 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 260 | <code>.sidebar p {</code> | Starts the rule for .sidebar p. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 261 | <code>  font-size: 12px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 12px. |
| 262 | <code>  line-height: 1.55;</code> | Controls line-box height; unitless values multiply the current font size. Assigned value: 1.55. |
| 263 | <code>  max-width: 190px;</code> | Caps growth while permitting the box to shrink on smaller screens. Assigned value: 190px. |
| 264 | <code>  margin: 0;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 0. |
| 265 | <code>  color: #627368;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #627368. |
| 266 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 267 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 268 | <code>.sidebar button {</code> | Starts the rule for .sidebar button. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 269 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 270 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 271 | <code>  gap: 8px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 8px. |
| 272 | <code>  padding: 0;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 0. |
| 273 | <code>  border: 0;</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 0. |
| 274 | <code>  background: transparent;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: transparent. |
| 275 | <code>  color: inherit;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: inherit. |
| 276 | <code>  font-size: 12px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 12px. |
| 277 | <code>  font-weight: 800;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 800. |
| 278 | <code>  margin-top: 19px;</code> | Adds spacing before this block. Assigned value: 19px. |
| 279 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 280 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 281 | <code>.sidebar button:hover {</code> | Starts the rule for .sidebar button:hover. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 282 | <code>  gap: 13px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 13px. |
| 283 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 284 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 285 | <code>.tiny-note {</code> | Starts the rule for .tiny-note. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 286 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 287 | <code>  gap: 10px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 10px. |
| 288 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 289 | <code>  font-size: 11px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 11px. |
| 290 | <code>  line-height: 1.5;</code> | Controls line-box height; unitless values multiply the current font size. Assigned value: 1.5. |
| 291 | <code>  padding: 5px 8px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 5px 8px. |
| 292 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 293 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 294 | <code>.tiny-note svg {</code> | Starts the rule for .tiny-note svg. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 295 | <code>  flex: none;</code> | Sets this CSS property for the currently matched selector. Assigned value: none. |
| 296 | <code>  color: var(--green);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--green). |
| 297 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 298 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 299 | <code>.how-strip {</code> | Starts the rule for .how-strip. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 300 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 301 | <code>  grid-template-columns: repeat(3, 1fr);</code> | Defines explicit column tracks. repeat makes equal tracks; minmax(0, 1fr) allows a track to shrink below intrinsic content width. Assigned value: repeat(3, 1fr). |
| 302 | <code>  border-top: 1px solid var(--line);</code> | Draws or removes a top separator, used when the level list stacks below the grid. Assigned value: 1px solid var(--line). |
| 303 | <code>  border-bottom: 1px solid var(--line);</code> | Draws a lower separator. Assigned value: 1px solid var(--line). |
| 304 | <code>  margin: 48px 0 54px;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 48px 0 54px. |
| 305 | <code>  padding: 23px 0;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 23px 0. |
| 306 | <code>  letter-spacing: 0;</code> | Adjusts the distance between letter glyphs. Assigned value: 0. |
| 307 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 308 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 309 | <code>.how-strip &gt; div {</code> | Starts the rule for .how-strip &gt; div. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 310 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 311 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 312 | <code>  justify-content: center;</code> | Aligns the whole group of children on the main/inline axis, such as centering number labels inside level buttons. Assigned value: center. |
| 313 | <code>  gap: 9px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 9px. |
| 314 | <code>  border-right: 1px solid var(--line);</code> | Draws a right separator such as the dividers between statistics. Assigned value: 1px solid var(--line). |
| 315 | <code>  font-size: 10px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 10px. |
| 316 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 317 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 318 | <code>.how-strip &gt; div:last-child {</code> | Starts the rule for .how-strip &gt; div:last-child. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 319 | <code>  border: 0;</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 0. |
| 320 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 321 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 322 | <code>.how-strip strong {</code> | Starts the rule for .how-strip strong. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 323 | <code>  letter-spacing: 0.1em;</code> | Adjusts the distance between letter glyphs. Assigned value: 0.1em. |
| 324 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 325 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 326 | <code>.how-strip span:last-child {</code> | Starts the rule for .how-strip span:last-child. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 327 | <code>  font-size: 11px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 11px. |
| 328 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 329 | <code>  font-weight: 500;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 500. |
| 330 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 331 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 332 | <code>.how-number {</code> | Starts the rule for .how-number. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 333 | <code>  color: var(--accent);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--accent). |
| 334 | <code>  font-weight: 800;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 800. |
| 335 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 336 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 337 | <code>@media (max-width: 900px) {</code> | Applies conditional rules based on viewport size or user preferences such as reduced motion. |
| 338 | <code>  .game-layout {</code> | Starts the rule for .game-layout. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 339 | <code>      grid-template-columns: minmax(0, 1fr);</code> | Defines explicit column tracks. repeat makes equal tracks; minmax(0, 1fr) allows a track to shrink below intrinsic content width. Assigned value: minmax(0, 1fr). |
| 340 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 341 | <code>  .sidebar {</code> | Starts the rule for .sidebar. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 342 | <code>      grid-template-columns: 1fr;</code> | Defines explicit column tracks. repeat makes equal tracks; minmax(0, 1fr) allows a track to shrink below intrinsic content width. Assigned value: 1fr. |
| 343 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 344 | <code>  .tip-card {</code> | Starts the rule for .tip-card. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 345 | <code>      min-height: 210px;</code> | Sets the height floor. Zero on cells permits equal tracks to control their height rather than intrinsic button contents. Assigned value: 210px. |
| 346 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 347 | <code>  .sidebar p {</code> | Starts the rule for .sidebar p. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 348 | <code>      max-width: none;</code> | Caps growth while permitting the box to shrink on smaller screens. Assigned value: none. |
| 349 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 350 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 351 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 352 | <code>@media (max-width: 620px) {</code> | Applies conditional rules based on viewport size or user preferences such as reduced motion. |
| 353 | <code>  .mode-bar {</code> | Starts the rule for .mode-bar. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 354 | <code>      height: 40px;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 40px. |
| 355 | <code>      gap: 2px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 2px. |
| 356 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 357 | <code>  .mode-button {</code> | Starts the rule for .mode-button. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 358 | <code>      padding: 10px 11px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 10px 11px. |
| 359 | <code>      font-size: 11px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 11px. |
| 360 | <code>      width: 100%;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 100%. |
| 361 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 362 | <code>  .game-card-top {</code> | Starts the rule for .game-card-top. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 363 | <code>      padding: 20px 18px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 20px 18px. |
| 364 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 365 | <code>  .game-card h2 {</code> | Starts the rule for .game-card h2. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 366 | <code>      font-size: 23px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 23px. |
| 367 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 368 | <code>  .new-game {</code> | Starts the rule for .new-game. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 369 | <code>      font-size: 11px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 11px. |
| 370 | <code>      padding: 9px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 9px. |
| 371 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 372 | <code>  .stats-row {</code> | Starts the rule for .stats-row. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 373 | <code>      margin: 0 17px 19px;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 0 17px 19px. |
| 374 | <code>      padding: 14px 0;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 14px 0. |
| 375 | <code>      grid-template-columns: repeat(3, minmax(0, 1fr));</code> | Defines explicit column tracks. repeat makes equal tracks; minmax(0, 1fr) allows a track to shrink below intrinsic content width. Assigned value: repeat(3, minmax(0, 1fr)). |
| 376 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 377 | <code>  .stat {</code> | Starts the rule for .stat. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 378 | <code>      gap: 5px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 5px. |
| 379 | <code>      min-width: 0;</code> | Sets the width floor. Zero lets grid children shrink instead of allowing intrinsic text/content to widen the board. Assigned value: 0. |
| 380 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 381 | <code>  .stat-label {</code> | Starts the rule for .stat-label. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 382 | <code>      font-size: 7px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 7px. |
| 383 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 384 | <code>  .stat strong {</code> | Starts the rule for .stat strong. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 385 | <code>      font-size: 16px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 16px. |
| 386 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 387 | <code>  .board-meta {</code> | Starts the rule for .board-meta. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 388 | <code>      font-size: 8px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 8px. |
| 389 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 390 | <code>  .sidebar {</code> | Starts the rule for .sidebar. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 391 | <code>      grid-template-columns: 1fr;</code> | Defines explicit column tracks. repeat makes equal tracks; minmax(0, 1fr) allows a track to shrink below intrinsic content width. Assigned value: 1fr. |
| 392 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 393 | <code>  .tip-card {</code> | Starts the rule for .tip-card. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 394 | <code>      min-height: 0;</code> | Sets the height floor. Zero on cells permits equal tracks to control their height rather than intrinsic button contents. Assigned value: 0. |
| 395 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 396 | <code>  .how-strip {</code> | Starts the rule for .how-strip. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 397 | <code>      display: none;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: none. |
| 398 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 399 | <code>  .game-card,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 400 | <code>  .stats-row {</code> | Starts the rule for .stats-row. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 401 | <code>      min-width: 0;</code> | Sets the width floor. Zero lets grid children shrink instead of allowing intrinsic text/content to widen the board. Assigned value: 0. |
| 402 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 403 | <code>  .stat-icon {</code> | Starts the rule for .stat-icon. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 404 | <code>      display: none;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: none. |
| 405 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 406 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |

## src/styles/shell.css

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>/* Site header, game introductions, and footer. */</code> | Comment describing this stylesheet section; it is not an active style rule. |
| 2 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 3 | <code>.site-header {</code> | Starts the rule for .site-header. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 4 | <code>  height: 76px;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 76px. |
| 5 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 6 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 7 | <code>  justify-content: space-between;</code> | Aligns the whole group of children on the main/inline axis, such as centering number labels inside level buttons. Assigned value: space-between. |
| 8 | <code>  padding: 0 max(5vw, 24px);</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 0 max(5vw, 24px). |
| 9 | <code>  background: var(--surface);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--surface). |
| 10 | <code>  border-bottom: 1px solid var(--line);</code> | Draws a lower separator. Assigned value: 1px solid var(--line). |
| 11 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 12 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 13 | <code>.brand {</code> | Starts the rule for .brand. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 14 | <code>  text-decoration: none;</code> | Adds or removes decorations such as underlines or strike-through. Assigned value: none. |
| 15 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 16 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 17 | <code>  gap: 11px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 11px. |
| 18 | <code>  font-family: 'Space Grotesk', sans-serif;</code> | Selects preferred typefaces with fallback fonts. Assigned value: 'Space Grotesk', sans-serif. |
| 19 | <code>  font-size: 18px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 18px. |
| 20 | <code>  font-weight: 700;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 700. |
| 21 | <code>  letter-spacing: -0.07em;</code> | Adjusts the distance between letter glyphs. Assigned value: -0.07em. |
| 22 | <code>  line-height: 1;</code> | Controls line-box height; unitless values multiply the current font size. Assigned value: 1. |
| 23 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 24 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 25 | <code>.brand-mark {</code> | Starts the rule for .brand-mark. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 26 | <code>  width: 34px;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 34px. |
| 27 | <code>  height: 34px;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 34px. |
| 28 | <code>  border-radius: 10px;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 10px. |
| 29 | <code>  background: var(--accent);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--accent). |
| 30 | <code>  color: white;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: white. |
| 31 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 32 | <code>  place-items: center;</code> | Sets both item-alignment axes together; center puts the dot/number in the middle. Assigned value: center. |
| 33 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 34 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 35 | <code>.brand-light {</code> | Starts the rule for .brand-light. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 36 | <code>  font-weight: 400;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 400. |
| 37 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 38 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 39 | <code>.brand small {</code> | Starts the rule for .brand small. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 40 | <code>  display: block;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: block. |
| 41 | <code>  font-family: 'DM Sans', sans-serif;</code> | Selects preferred typefaces with fallback fonts. Assigned value: 'DM Sans', sans-serif. |
| 42 | <code>  font-size: 8px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 8px. |
| 43 | <code>  letter-spacing: 0.22em;</code> | Adjusts the distance between letter glyphs. Assigned value: 0.22em. |
| 44 | <code>  font-weight: 800;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 800. |
| 45 | <code>  margin-top: 5px;</code> | Adds spacing before this block. Assigned value: 5px. |
| 46 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 47 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 48 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 49 | <code>.header-right {</code> | Starts the rule for .header-right. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 50 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 51 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 52 | <code>  gap: 26px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 26px. |
| 53 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 54 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 55 | <code>.header-edition {</code> | Starts the rule for .header-edition. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 56 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 57 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 58 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 59 | <code>.icon-button {</code> | Starts the rule for .icon-button. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 60 | <code>  width: 36px;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 36px. |
| 61 | <code>  height: 36px;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 36px. |
| 62 | <code>  border: 1px solid var(--line);</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 1px solid var(--line). |
| 63 | <code>  border-radius: 50%;</code> | Rounds corners; 50% on a square produces a circle. Assigned value: 50%. |
| 64 | <code>  background: var(--surface);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--surface). |
| 65 | <code>  color: var(--ink);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--ink). |
| 66 | <code>  display: grid;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: grid. |
| 67 | <code>  place-items: center;</code> | Sets both item-alignment axes together; center puts the dot/number in the middle. Assigned value: center. |
| 68 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 69 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 70 | <code>.icon-button:hover {</code> | Starts the rule for .icon-button:hover. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 71 | <code>  border-color: var(--accent);</code> | Changes only border color, leaving width and style intact. Assigned value: var(--accent). |
| 72 | <code>  color: var(--accent);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--accent). |
| 73 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 74 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 75 | <code>main {</code> | Starts the rule for main. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 76 | <code>  max-width: 1260px;</code> | Caps growth while permitting the box to shrink on smaller screens. Assigned value: 1260px. |
| 77 | <code>  padding: 0 32px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 0 32px. |
| 78 | <code>  margin: auto;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: auto. |
| 79 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 80 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 81 | <code>.intro {</code> | Starts the rule for .intro. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 82 | <code>  text-align: center;</code> | Aligns inline content within its box. Assigned value: center. |
| 83 | <code>  padding: 55px 0 46px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 55px 0 46px. |
| 84 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 85 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 86 | <code>.eyebrow {</code> | Starts the rule for .eyebrow. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 87 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 88 | <code>  align-items: center;</code> | Aligns children on the cross/block axis; start prevents taller neighboring content from stretching the board. Assigned value: center. |
| 89 | <code>  justify-content: center;</code> | Aligns the whole group of children on the main/inline axis, such as centering number labels inside level buttons. Assigned value: center. |
| 90 | <code>  gap: 12px;</code> | Sets spacing between grid/flex children without adding space outside the group. Assigned value: 12px. |
| 91 | <code>  color: var(--green);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--green). |
| 92 | <code>  font-size: 10px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 10px. |
| 93 | <code>  font-weight: 800;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 800. |
| 94 | <code>  letter-spacing: 0.23em;</code> | Adjusts the distance between letter glyphs. Assigned value: 0.23em. |
| 95 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 96 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 97 | <code>.eyebrow-line {</code> | Starts the rule for .eyebrow-line. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 98 | <code>  width: 18px;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 18px. |
| 99 | <code>  height: 1px;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 1px. |
| 100 | <code>  background: var(--green);</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: var(--green). |
| 101 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 102 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 103 | <code>.intro h1 {</code> | Starts the rule for .intro h1. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 104 | <code>  font-family: 'Space Grotesk', sans-serif;</code> | Selects preferred typefaces with fallback fonts. Assigned value: 'Space Grotesk', sans-serif. |
| 105 | <code>  font-size: clamp(46px, 7vw, 82px);</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: clamp(46px, 7vw, 82px). |
| 106 | <code>  line-height: 1;</code> | Controls line-box height; unitless values multiply the current font size. Assigned value: 1. |
| 107 | <code>  letter-spacing: -0.075em;</code> | Adjusts the distance between letter glyphs. Assigned value: -0.075em. |
| 108 | <code>  margin: 17px 0 13px;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 17px 0 13px. |
| 109 | <code>  font-weight: 700;</code> | Sets text emphasis by numeric weight, such as 700 for bold. Assigned value: 700. |
| 110 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 111 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 112 | <code>.title-dot {</code> | Starts the rule for .title-dot. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 113 | <code>  color: var(--accent);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--accent). |
| 114 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 115 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 116 | <code>.intro p {</code> | Starts the rule for .intro p. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 117 | <code>  font-size: 15px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 15px. |
| 118 | <code>  line-height: 1.5;</code> | Controls line-box height; unitless values multiply the current font size. Assigned value: 1.5. |
| 119 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 120 | <code>  margin: 0;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 0. |
| 121 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 122 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 123 | <code>footer {</code> | Starts the rule for footer. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 124 | <code>  border-top: 1px solid var(--line);</code> | Draws or removes a top separator, used when the level list stacks below the grid. Assigned value: 1px solid var(--line). |
| 125 | <code>  padding: 25px max(5vw, 24px);</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 25px max(5vw, 24px). |
| 126 | <code>  display: flex;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: flex. |
| 127 | <code>  justify-content: space-between;</code> | Aligns the whole group of children on the main/inline axis, such as centering number labels inside level buttons. Assigned value: space-between. |
| 128 | <code>  color: var(--muted);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--muted). |
| 129 | <code>  font-size: 9px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 9px. |
| 130 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 131 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 132 | <code>.footer-star {</code> | Starts the rule for .footer-star. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 133 | <code>  color: var(--accent);</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: var(--accent). |
| 134 | <code>  font-size: 14px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 14px. |
| 135 | <code>  padding: 0 3px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 0 3px. |
| 136 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 137 | <code> </code> | Blank line separates related rules for readability; it has no visual effect. |
| 138 | <code>@media (max-width: 620px) {</code> | Applies conditional rules based on viewport size or user preferences such as reduced motion. |
| 139 | <code>  .site-header {</code> | Starts the rule for .site-header. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 140 | <code>      height: 64px;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 64px. |
| 141 | <code>      padding: 0 18px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 0 18px. |
| 142 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 143 | <code>  .header-edition {</code> | Starts the rule for .header-edition. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 144 | <code>      display: none;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: none. |
| 145 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 146 | <code>  main {</code> | Starts the rule for main. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 147 | <code>      padding: 0 14px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 0 14px. |
| 148 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 149 | <code>  .intro {</code> | Starts the rule for .intro. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 150 | <code>      padding: 39px 0 33px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 39px 0 33px. |
| 151 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 152 | <code>  .eyebrow {</code> | Starts the rule for .eyebrow. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 153 | <code>      min-height: 28px;</code> | Sets the height floor. Zero on cells permits equal tracks to control their height rather than intrinsic button contents. Assigned value: 28px. |
| 154 | <code>      line-height: 14px;</code> | Controls line-box height; unitless values multiply the current font size. Assigned value: 14px. |
| 155 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 156 | <code>  .intro h1 {</code> | Starts the rule for .intro h1. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 157 | <code>      font-size: clamp(31px, 8.4vw, 43px);</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: clamp(31px, 8.4vw, 43px). |
| 158 | <code>      margin: 16px 0 12px;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 16px 0 12px. |
| 159 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 160 | <code>  .intro p {</code> | Starts the rule for .intro p. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 161 | <code>      font-size: 13px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 13px. |
| 162 | <code>      min-height: 3em;</code> | Sets the height floor. Zero on cells permits equal tracks to control their height rather than intrinsic button contents. Assigned value: 3em. |
| 163 | <code>      max-width: 280px;</code> | Caps growth while permitting the box to shrink on smaller screens. Assigned value: 280px. |
| 164 | <code>      margin: auto;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: auto. |
| 165 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 166 | <code>  footer {</code> | Starts the rule for footer. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 167 | <code>      margin-top: 38px;</code> | Adds spacing before this block. Assigned value: 38px. |
| 168 | <code>      padding: 22px 18px;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 22px 18px. |
| 169 | <code>      font-size: 8px;</code> | Sets text size; clamp chooses a fluid value constrained by minimum and maximum. Assigned value: 8px. |
| 170 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 171 | <code>  footer span:last-child {</code> | Starts the rule for footer span:last-child. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 172 | <code>      display: none;</code> | Chooses the layout algorithm: grid places children in tracks, flex arranges a row/column, block creates a block box. Assigned value: none. |
| 173 | <code>    }</code> | Closes this selector, conditional-rule, or keyframe block. |
| 174 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |

## src/index.css

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&amp;family=Space+Grotesk:wght@400;500;600;700&amp;display=swap');</code> | Loads another stylesheet before the following styles. Imports share the theme, shell, layout, dialogs, and celebration across games. |
| 2 | <code>:root {</code> | Starts the rule for :root. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 3 | <code>  font-family: 'DM Sans', Arial, sans-serif;</code> | Selects preferred typefaces with fallback fonts. Assigned value: 'DM Sans', Arial, sans-serif. |
| 4 | <code>  color: #202623;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: #202623. |
| 5 | <code>  background: #f8f8f4;</code> | Sets the background paint. Theme variables resolve from the surrounding app-shell, including the dark theme. Assigned value: #f8f8f4. |
| 6 | <code>  font-synthesis: none;</code> | Controls whether the browser invents missing font weights/styles. Assigned value: none. |
| 7 | <code>  text-rendering: optimizeLegibility;</code> | Hints how the browser prioritizes text rendering. Assigned value: optimizeLegibility. |
| 8 | <code>  -webkit-font-smoothing: antialiased;</code> | Requests antialiased text rendering on supporting WebKit-based platforms. Assigned value: antialiased. |
| 9 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 10 | <code>* {</code> | Starts the rule for *. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 11 | <code>  box-sizing: border-box;</code> | border-box includes padding and border inside assigned width/height, keeping the square board geometry consistent. Assigned value: border-box. |
| 12 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 13 | <code>html {</code> | Starts the rule for html. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 14 | <code>  scroll-behavior: smooth;</code> | Chooses animated versus immediate scrolling for page anchors. Assigned value: smooth. |
| 15 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 16 | <code>body {</code> | Starts the rule for body. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 17 | <code>  margin: 0;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: 0. |
| 18 | <code>  min-width: 320px;</code> | Sets the width floor. Zero lets grid children shrink instead of allowing intrinsic text/content to widen the board. Assigned value: 320px. |
| 19 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 20 | <code>button {</code> | Starts the rule for button. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 21 | <code>  font: inherit;</code> | Sets multiple font properties in one shorthand, including weight, size/line-height, and family. Assigned value: inherit. |
| 22 | <code>  cursor: pointer;</code> | Chooses the pointer shape, distinguishing interactive controls from disabled controls. Assigned value: pointer. |
| 23 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 24 | <code>button:focus-visible,</code> | Continues the selector list; the next declarations apply to each listed selector. |
| 25 | <code>a:focus-visible {</code> | Starts the rule for a:focus-visible. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 26 | <code>  outline: 3px solid #ff6b42;</code> | Draws a keyboard-focus indicator without taking up layout space. Assigned value: 3px solid #ff6b42. |
| 27 | <code>  outline-offset: 3px;</code> | Moves that indicator outward or, with a negative value, inward to remain visible inside clipped cells. Assigned value: 3px. |
| 28 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 29 | <code>a {</code> | Starts the rule for a. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 30 | <code>  color: inherit;</code> | Sets foreground/text color; currentColor in decorative effects inherits this value. Assigned value: inherit. |
| 31 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 32 | <code>#root {</code> | Starts the rule for #root. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 33 | <code>  min-height: 100vh;</code> | Sets the height floor. Zero on cells permits equal tracks to control their height rather than intrinsic button contents. Assigned value: 100vh. |
| 34 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |
| 35 | <code>.sr-only {</code> | Starts the rule for .sr-only. Descendant selectors require the stated ancestry; :hover, :disabled, :focus-visible, and [open] target those states. |
| 36 | <code>  position: absolute;</code> | relative establishes a positioning reference without removing the element from flow; absolute overlays relative to an ancestor; fixed anchors to the viewport. Assigned value: absolute. |
| 37 | <code>  width: 1px;</code> | Sets horizontal box size; percentages scale with the containing box. Assigned value: 1px. |
| 38 | <code>  height: 1px;</code> | Sets vertical box size; 100% overlays match their containing box. Assigned value: 1px. |
| 39 | <code>  padding: 0;</code> | Adds inner spacing between a box edge and its content; shorthand follows top/right/bottom/left order. Assigned value: 0. |
| 40 | <code>  margin: -1px;</code> | Adds outer spacing; auto horizontal margins center an item when free space remains. Assigned value: -1px. |
| 41 | <code>  overflow: hidden;</code> | Controls content outside the box: hidden clips rounded board corners; auto allows dialog scrolling. Assigned value: hidden. |
| 42 | <code>  clip: rect(0, 0, 0, 0);</code> | Clips visually hidden accessibility-only content to a zero rectangle without removing it from assistive technology. Assigned value: rect(0, 0, 0, 0). |
| 43 | <code>  white-space: nowrap;</code> | Controls wrapping, keeping short control labels or visually hidden text on one line. Assigned value: nowrap. |
| 44 | <code>  border: 0;</code> | Sets box-edge thickness, style, and color; zero removes native button/dialog borders. Assigned value: 0. |
| 45 | <code>}</code> | Closes this selector, conditional-rule, or keyframe block. |

## src/App.css

| Line | Source | Explanation |
| --- | --- | --- |
| 1 | <code>@import './styles/theme.css';</code> | Loads another stylesheet before the following styles. Imports share the theme, shell, layout, dialogs, and celebration across games. |
| 2 | <code>@import './styles/shell.css';</code> | Loads another stylesheet before the following styles. Imports share the theme, shell, layout, dialogs, and celebration across games. |
| 3 | <code>@import './styles/game-layout.css';</code> | Loads another stylesheet before the following styles. Imports share the theme, shell, layout, dialogs, and celebration across games. |
| 4 | <code>@import './components/GameList.css';</code> | Loads another stylesheet before the following styles. Imports share the theme, shell, layout, dialogs, and celebration across games. |
| 5 | <code>@import './components/Dialogs.css';</code> | Loads another stylesheet before the following styles. Imports share the theme, shell, layout, dialogs, and celebration across games. |
| 6 | <code>@import './components/Fireworks.css';</code> | Loads another stylesheet before the following styles. Imports share the theme, shell, layout, dialogs, and celebration across games. |

## Startup and navigation integration

**src/main.tsx:** imports StrictMode, createRoot, global CSS, and App. It finds
the root element in index.html, creates a React root, and renders App inside
StrictMode. The exclamation mark after getElementById is a compile-time assertion
that the element exists. StrictMode performs additional development checks,
including effect setup/cleanup replay; it is not part of the game's rules.

**src/games/catalog.ts:** GAMES is the central readonly list of game metadata.
The Color Link row supplies id/query colorlink, display label Color Link, and
collection number 06. GameName is derived from that tuple so navigation remains
typed automatically. gameFromSearch reads the game query and finds a matching
catalog row, defaulting to Minesweeper for absent/unknown values. gameUrl copies
a URL, updates/removes only its game parameter, and preserves path, other query
parameters, and hash.

**src/App.tsx:** imports ColorLink and stores activeGame initialized from the
URL. Its selectGame callback avoids selecting the current game, creates a URL
with gameUrl, pushes browser history, and delegates to changeGame. changeGame
clears registered saved progress and replaces activeGame. Color Link has no
registered localStorage progress key, so clearGameProgress returns without any
storage change for it. Conditional rendering mounts ColorLink only for that ID,
passing onSelectGame=selectGame. Leaving unmounts it, discarding its component
state. A popstate listener handles browser Back/Forward with the same transition.
The theme state is separate and persists in localStorage. The app-shell dark
class selects alternate CSS variables; all board and shared dialog styles inherit
those variables. The shared header/footer wrap the selected game.

## Tests and what their evidence means

tests/colorlink.test.mjs imports the pure TypeScript rules and data through
Node's strip-types support. It verifies tip resumption, middle truncation,
unchanged original snapshots, dot restart priority, empty-cell rejection,
adjacency including row boundaries, backtracking, collision rejection,
bidirectional endpoint connections, and full-board validation.

The catalog test draws every known answer through extendPath one square at a
time, requiring each move to return a changed object and the final board to be
solved. It also tests catalog cycling and unique IDs. The variety test normalizes
endpoint layouts across all four rotations and both reflection states, sorts
pair endpoints to ignore direction, sorts pairs to ignore colors, then requires
all ten normalized signatures to differ. It also requires 3-, 4-, and 5-pair
boards to exist. Those tests establish legal solvability and geometric variety;
they do not establish uniqueness, a difficulty ordering, or browser input behavior.

The shared navigation test round-trips every game route, including Color Link.
npm run build checks TypeScript and creates the Vite bundle; npm run lint checks
configured static code rules. Neither command simulates a mouse or touchscreen.

## Suggested reading order

Read the puzzle types, startPath/extendPath/isSolved, state and refs, begin/extend/
finish, pointer movement, keyboard movement, JSX/SVG, CSS, and finally the shared
clock/modal components. Revisit the complete interaction example as you go.
