# AirChess

A free chess website for reviewing, analysing and practising, with no account. The Stockfish
engine runs in your browser, and your games, reviews and progress are saved on your own device.

Live site: https://airchess.airchess.workers.dev

## What it does

- **Game review.** Import games from Chess.com, Lichess or PGN. Every move gets a label, each side
  gets an accuracy score, mistakes are explained in plain English, and you can retry them.
- **Analysis board.** Stockfish with several lines, the Lichess opening explorer, PGN import and
  export, a position editor and share links.
- **Puzzles.** 125,146 puzzles from the Lichess puzzle database, a puzzle rating, themes, a daily
  puzzle and Updraft, a timed mode.
- **Play the computer.** Eight opponents from beginner to full strength, plus a rating slider.
- **Flight School.** Lessons from how the pieces move to tactics, and Board Vision drills.
- **Insights.** Patterns across your recent games: openings, colours, the clock, and where your
  mistakes happen.
- **Day and Night.** Two themes with a sky that changes with them, plus board and piece choices.

## How it works

The site is static files: SvelteKit with the static adapter, hosted on Cloudflare Workers static
assets. There is no server code. Stockfish runs as WebAssembly in a Web Worker, multi-threaded when
the page is cross-origin isolated (`static/_headers` sets the headers for that). Data is stored in
IndexedDB with Dexie. The only network calls go to Chess.com and Lichess, for importing games and
for the opening explorer.

## Running it

Needs Node.js 22.17 or later (SvelteKit's minimum).

```sh
npm install
npm run dev
```

`npm run dev` and `npm run build` first run `scripts/copy-assets.mjs`, which copies the Stockfish
builds and the cburnett pieces out of `node_modules` into `static/`. Those copies are not in git.

```sh
npm run check      # type check
npx vitest run     # unit tests
npm run build      # production build into build/
npm run preview:cf # serve the build with Wrangler, as Cloudflare will
npm run deploy     # build and deploy with Wrangler
```

## Data files

`static/puzzles/` is built from the [Lichess puzzle database](https://database.lichess.org/#puzzles)
(CC0) by `scripts/build-puzzles.mjs`. To rebuild it, download `lichess_db_puzzle.csv.zst` and run:

```sh
node scripts/build-puzzles.mjs path/to/lichess_db_puzzle.csv.zst
```

The AirChess piece set in `static/pieces/airchess/` is drawn by `scripts/build-pieces.mjs`
(`npm run pieces`).

## Licence

AirChess is free software under the GNU General Public License, version 3 or later. See
[LICENSE](LICENSE). It is built on Stockfish, Chessground and chessops, which use the same
licence. The site's [credits page](https://airchess.airchess.workers.dev/credits) lists every
part and its licence.
