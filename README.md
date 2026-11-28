# Fieldnotes Game Lab

A small collection of polished browser games built with React, TypeScript, and Vite.

## Run locally

```sh
npm install
npm run dev
```

Run `npm run test`, `npm run lint`, and `npm run build` before shipping. The tests use Node.js 22 or newer.

## Leaderboards

The GitHub Pages build sets `VITE_API_ORIGIN` in `.github/workflows/deploy.yml` to the Railway backend address. Local development leaves this unset and uses Vite's `/api` proxy. The API allows browser requests from `https://wwllnn.github.io`; override `app.cors.allowed-origin` when using a different frontend origin.

On Railway, set the service Root Directory to `/backend` so it builds the Spring Boot Dockerfile instead of the Vite frontend. Attach a volume at `/app/data` and set `DATABASE_URL=jdbc:h2:file:/app/data/leaderboard`. Generate a public domain targeting port 8080. Check `/api/leaderboards/minesweeper/beginner`: it should return a JSON array, not HTML.

All eight games have public top-ten leaderboards backed by a Spring Boot REST API, JDBC, Flyway migrations, and a persistent H2 database. Submit a completed game using a nickname; no account is required. Each round has a unique submission ID so retrying a request does not create duplicate entries. Nicknames are public and are not unique identities. Multiple rounds from the same nickname can appear.

Start the API with Docker Desktop running:

```sh
docker compose up --build -d
npm run dev
```

Alternatively, install Java 21 and Maven, then run these commands in another terminal:

```sh
cd backend
mvn spring-boot:run
```

Database files are saved in `backend/data/` when started this way. Docker uses a named volume that survives restarts. From the repository root, run backend integration tests with `mvn -f backend/pom.xml verify`.

Vite forwards `/api` to `http://127.0.0.1:8080` during development. For production, serve the frontend and proxy `/api` to the backend on the same origin. A static frontend deployment alone cannot serve global rankings. If the API is unavailable, games still work and the leaderboard offers a retry.

| Game | Separate boards | Ranking / eligible results |
| --- | --- | --- |
| Minesweeper | Difficulty | Fastest winning clear |
| Wordle | Word length | Fewest guesses in a win |
| 2048 | Goal | Highest score when no moves or power-ups remain; continue after reaching the goal to finish the run |
| Sudoku | Difficulty, with/without hints | Fastest solution |
| Nonograms | Individual picture, with/without hints | Fastest solution |
| Color Link | Individual puzzle | Fastest solution |
| Sokoban | Individual level | Fewest moves in a solution |
| Solitaire | Draw one / draw three | Fastest winning deal |

Practice tools such as undo, suggestions, and 2048 power-ups remain available. Results are community submitted: the API validates routes, nicknames, and numeric bounds, but does not verify game replays, prevent spoofed scores, or authenticate players. Add replay validation and deployment-level rate limiting before treating rankings as competitive. Equal results are ordered by submission time and then submission ID.

API endpoints:

```text
GET  /api/leaderboards/{game}/{mode}   -> up to ten entries
POST /api/leaderboards/{game}/{mode}   -> 204 on success or an identical retry
```

POST JSON: `{ "submissionId": "<UUID>", "playerName": "Player", "value": 42 }`.
Game IDs match `src/games/catalog.ts`. Mode keys come from each game's leaderboard component. Returns 400 for invalid input, 404 for unknown boards, and 409 when a submission ID is reused with different data. API configuration supports `PORT`, `DATABASE_URL` (a JDBC H2 URL), `DATABASE_USERNAME`, and `DATABASE_PASSWORD` environment variables.

## Games

**Minesweeper** has beginner, intermediate, and expert boards. The first reveal and its neighbors are safe. Right-click or use flag mode to mark mines; click an open number to chord. Wins show fireworks, while losses animate outward from the triggered mine. Best times are stored in the browser.

**Wordle-style game** offers 5-, 6-, and 7-letter modes with six guesses per round. Changing word length starts a fresh round immediately; New word and Play again keep the selected length. Type or use the on-screen keyboard. Green means the right letter in the right place, orange means the letter is elsewhere, and gray means it is absent or already counted. Repeated letters are scored correctly. The modes include 1,373 / 1,669 / 1,786 possible answers and accept 6,510 / 10,580 / 15,602 guesses respectively; made-up entries are rejected. The possible-answer list narrows after each guess and follows the selected word length. Wordle and its dictionaries load when the game is opened.

**2048** uses a 4×4 board with 512, 1024, and 2048 goal modes. Slide tiles with arrow keys, WASD, the on-screen arrows, or touch swipes. Matching tiles merge once per move, and only successful moves add a new tile. Reach the selected goal to win, then keep playing if you like. Best scores are stored separately for each goal in the browser.

**Sudoku** offers easy, medium, and hard puzzles with a verified unique solution. Difficulty sets the target number of starting clues (42, 34, or 28; uniqueness may require more). Use the number pad or keyboard, pencil notes, erase, undo, and hints. Conflicting entries are highlighted, and progress saves automatically in the browser. The reminder card opens How to play. Open directly with `?game=sudoku`.

**Nonograms** reveals pixel illustrations from numbered row and column clues on 5×5, 10×10, and 15×15 boards. Each puzzle in the original illustration catalog has a verified unique solution. Fill, cross out, or erase with taps, mouse drags, or touch drags; right-click crosses out. Arrow keys move, F fills, X crosses out, and Delete erases. Each stroke is one undo step. Hints reveal or correct a cell. Matching clues dim automatically, and filling the picture wins without requiring every empty square to be crossed out. Progress, hints, time, and up to 100 undo steps save locally. New puzzles rotate through the catalog, and the reminder card opens How to play. Open directly with `?game=nonograms`.

Use the collection list beneath each reminder card to switch games. Switching games starts fresh and clears saved puzzle progress; browser back and forward follow the same behavior. Reloading the current page still restores saved progress. Sudoku difficulty changes immediately without a confirmation prompt. Each game also has a direct URL. The theme preference and best scores remain stored in the browser.

## Structure

- `src/App.tsx` owns the shared header, theme, and selected game.
- `src/App.css` imports the shared theme, site shell, game layout, collection navigation, dialogs, and fireworks. Each game component imports its own stylesheet.
- `src/styles/` contains the shared theme, site shell, and game layout; component and game styles live alongside their implementations. Each stylesheet includes its own responsive rules.
- `src/games/catalog.ts` defines the game collection and URL mappings.
- `src/components/` contains the collection list, shared status label, instructions, puzzle results, and fireworks.
- `src/hooks/` shares the active-tab game clock and native dialog focus handling.
- `src/utils/formatTime.ts` formats game timers consistently.
- `src/games/minesweeper/` contains the Minesweeper interface, board rules, and mine-wave timing.
- `src/games/wordle/` contains the Wordle interface, scoring rules, answer and guess lists, and styles. The lists include words from [wordlist-english 1.2.1](https://github.com/jacksonrayhamilton/wordlist-english), derived from SCOWL; see `WORDLIST-LICENSE.txt` in that directory for attribution.
- Wordle's dictionaries are organized by length in `words5letters.ts`, `words6letters.ts`, and `words7letters.ts`. Each exports answers and additional valid guesses; `wordLists.ts` connects them to the game modes.
- `src/games/merge2048/` contains the 2048 interface, styles, and pure 2D board rules.
- `src/games/sudoku/` contains the Sudoku interface, styles, puzzle generation, uniqueness solver, and validated save sessions.
- `src/games/nonograms/` contains the Nonograms interface, illustration catalog, clues, uniqueness solver, and session reducer.
- `tests/` covers the games' core rules.
