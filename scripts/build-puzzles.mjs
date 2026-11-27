// Builds the AirChess puzzle set from the Lichess puzzle database (CC0).
// Usage: node scripts/build-puzzles.mjs <path to lichess_db_puzzle.csv.zst>
// Keeps well-rated, often-played puzzles and samples a balanced set per 100-point rating band,
// written to static/puzzles/ as small JSON files (well under Cloudflare's per-file limit).
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zstdLines } from './zstd-lines.mjs';

const input = process.argv[2];
if (!input) {
	console.error('Usage: node scripts/build-puzzles.mjs <lichess_db_puzzle.csv.zst>');
	process.exit(1);
}

const PER_BAND = 6000;
const MIN_POPULARITY = 85;
const MIN_PLAYS = 500;
const MAX_DEVIATION = 85;
const LOW = 400;
const HIGH = 3000;

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'static', 'puzzles');

// Seeded random so the same input always gives the same set.
let seed = 20261127;
const rand = () => {
	seed = (seed + 0x6d2b79f5) >>> 0;
	let t = seed;
	t = Math.imul(t ^ (t >>> 15), t | 1);
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Reservoir sample per band, so every rating band gets a fair spread of the whole file. */
const bands = new Map();
let read = 0;
let kept = 0;

let header = null;
for await (const line of zstdLines(input)) {
	if (!header) {
		header = line.split(',');
		continue;
	}
	read++;
	const [id, fen, moves, rating, deviation, popularity, plays, themes] = line.split(',');
	const r = Number(rating);
	if (
		r < LOW ||
		r >= HIGH ||
		Number(popularity) < MIN_POPULARITY ||
		Number(plays) < MIN_PLAYS ||
		Number(deviation) > MAX_DEVIATION
	) {
		continue;
	}
	kept++;
	const band = Math.floor(r / 100) * 100;
	let b = bands.get(band);
	if (!b) bands.set(band, (b = { seen: 0, items: [] }));
	b.seen++;
	const row = [id, fen, moves, r, themes];
	if (b.items.length < PER_BAND) b.items.push(row);
	else {
		const j = Math.floor(rand() * b.seen);
		if (j < PER_BAND) b.items[j] = row;
	}
	if (read % 500000 === 0) console.log(`read ${read.toLocaleString()} puzzles, ${kept.toLocaleString()} pass the filters`);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const themeCount = new Map();
const index = [];
for (const [band, b] of [...bands.entries()].sort((a, c) => a[0] - c[0])) {
	b.items.sort((a, c) => a[3] - c[3]);
	for (const row of b.items) for (const t of row[4].split(' ')) themeCount.set(t, (themeCount.get(t) ?? 0) + 1);
	writeFileSync(join(out, `b${band}.json`), JSON.stringify(b.items));
	index.push({ band, count: b.items.length });
}

writeFileSync(
	join(out, 'index.json'),
	JSON.stringify(
		{
			source: 'Lichess puzzle database, database.lichess.org (CC0)',
			built: new Date().toISOString().slice(0, 10),
			filters: { MIN_POPULARITY, MIN_PLAYS, MAX_DEVIATION, PER_BAND },
			total: index.reduce((a, b) => a + b.count, 0),
			bands: index,
			themes: [...themeCount.entries()].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, count }))
		},
		null,
		1
	)
);

console.log(`Done. Read ${read.toLocaleString()}, ${kept.toLocaleString()} passed the filters, wrote ${index.reduce((a, b) => a + b.count, 0).toLocaleString()} puzzles in ${index.length} bands.`);
