// Fits the "estimated game rating" model from real rated Lichess games that Lichess analysed.
// Usage: node scripts/calibrate-rating.mjs <path to lichess_db_standard_rated_YYYY-MM.pgn.zst>
// Writes scripts/rating-model.json. The site does not use it yet: on held-back games the fit
// was barely better than guessing the average rating. The win-chance and accuracy maths match
// src/lib/review/accuracy.ts and classify.ts (capWin); keep them in step.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { zstdLines } from './zstd-lines.mjs';
import { fileURLToPath } from 'node:url';
import { FEATURES, features } from './rating-features.mjs';

const input = process.argv[2];
if (!input) {
	console.error('Usage: node scripts/calibrate-rating.mjs <lichess_db_standard_rated_YYYY-MM.pgn.zst>');
	process.exit(1);
}

const winFromCp = (cp) => {
	const c = Math.max(-1000, Math.min(1000, cp));
	return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1);
};
const parseEval = (s) => (s.startsWith('#') ? (s.startsWith('#-') ? -1000 : 1000) : Math.round(Number(s) * 100));

function baseSeconds(tc) {
	if (!tc || tc === '-') return null;
	const base = Number(tc.split('+')[0]);
	return Number.isFinite(base) ? base : null;
}

const train = [];
const test = [];
let games = 0;
let analysed = 0;

function handleGame(headers, movetext) {
	games++;
	if (!movetext.includes('%eval')) return;
	const we = Number(headers.WhiteElo);
	const be = Number(headers.BlackElo);
	const base = baseSeconds(headers.TimeControl);
	if (!we || !be || base === null) return;
	const evals = [...movetext.matchAll(/\[%eval ([^\]]+)\]/g)].map((m) => parseEval(m[1]));
	if (evals.length < 30) return;
	analysed++;
	const wins = [winFromCp(15), ...evals.map(winFromCp)];
	for (const side of ['white', 'black']) {
		const elo = side === 'white' ? we : be;
		if (elo < 800 || elo > 2800) continue;
		const f = features(wins, side, base);
		if (!f) continue;
		// Every fifth sample is held back to test the model honestly.
		(analysed % 5 === 0 ? test : train).push({ x: f, y: elo });
	}
}

let headers = {};
let movetext = '';
for await (const line of zstdLines(input)) {
	if (line.startsWith('[')) {
		if (movetext) {
			handleGame(headers, movetext);
			headers = {};
			movetext = '';
		}
		const m = line.match(/^\[(\w+) "(.*)"\]$/);
		if (m) headers[m[1]] = m[2];
	} else if (line.trim()) {
		movetext += line + ' ';
	}
	if (games && games % 200000 === 0 && !movetext) console.log(`${games.toLocaleString()} games read, ${analysed.toLocaleString()} analysed`);
}
if (movetext) handleGame(headers, movetext);

// Ordinary least squares with a little ridge regularisation, solved by Gaussian elimination.
function fit(rows, lambda = 1e-3) {
	const k = rows[0].x.length;
	const A = Array.from({ length: k }, () => new Array(k).fill(0));
	const b = new Array(k).fill(0);
	for (const { x, y } of rows) {
		for (let i = 0; i < k; i++) {
			b[i] += x[i] * y;
			for (let j = 0; j < k; j++) A[i][j] += x[i] * x[j];
		}
	}
	for (let i = 1; i < k; i++) A[i][i] += lambda * rows.length;
	for (let i = 0; i < k; i++) {
		let p = i;
		for (let r = i + 1; r < k; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
		[A[i], A[p]] = [A[p], A[i]];
		[b[i], b[p]] = [b[p], b[i]];
		for (let r = i + 1; r < k; r++) {
			const f = A[r][i] / A[i][i];
			for (let c = i; c < k; c++) A[r][c] -= f * A[i][c];
			b[r] -= f * b[i];
		}
	}
	const w = new Array(k).fill(0);
	for (let i = k - 1; i >= 0; i--) {
		let s = b[i];
		for (let c = i + 1; c < k; c++) s -= A[i][c] * w[c];
		w[i] = s / A[i][i];
	}
	return w;
}

if (train.length < 1000 || test.length < 200) {
	console.error(`Not enough analysed games to fit a model (train ${train.length}, test ${test.length}).`);
	process.exit(1);
}
const predict = (w, x) => x.reduce((s, v, i) => s + v * w[i], 0);
const coef = fit(train);
const meanY = train.reduce((s, r) => s + r.y, 0) / train.length;
let absErr = 0;
let sqErr = 0;
let sqBase = 0;
let absBase = 0;
const errors = [];
for (const r of test) {
	const p = predict(coef, r.x);
	errors.push(Math.abs(p - r.y));
	absErr += Math.abs(p - r.y);
	sqErr += (p - r.y) ** 2;
	absBase += Math.abs(meanY - r.y);
	sqBase += (meanY - r.y) ** 2;
}
errors.sort((a, b) => a - b);
const result = {
	source: `Lichess open database, ${input.match(/rated_(\d{4}-\d{2})/)?.[1] ?? 'unknown month'}, games with Lichess analysis (CC0)`,
	built: new Date().toISOString().slice(0, 10),
	features: FEATURES,
	coef,
	trainSize: train.length,
	testSize: test.length,
	mae: absErr / test.length,
	rmse: Math.sqrt(sqErr / test.length),
	r2: 1 - sqErr / sqBase,
	baselineMae: absBase / test.length,
	/** Half the players are estimated within this many points of their rating. */
	medianError: errors[Math.floor(errors.length / 2)],
	/** Four in five players are estimated within this many points. */
	p80Error: errors[Math.floor(errors.length * 0.8)]
};

// Kept beside the script: the first fit (2014-01) was too weak to show in reviews (see README notes).
const outFile = join(dirname(fileURLToPath(import.meta.url)), 'rating-model.json');
writeFileSync(outFile, JSON.stringify(result, null, 1));
console.log(`Games read: ${games.toLocaleString()}, analysed and used: ${analysed.toLocaleString()}`);
console.log(`Train ${train.length.toLocaleString()} / test ${test.length.toLocaleString()} player-games`);
console.log(`Test MAE ${result.mae.toFixed(0)} (guessing the average: ${result.baselineMae.toFixed(0)}), RMSE ${result.rmse.toFixed(0)}, R² ${result.r2.toFixed(3)}`);
console.log(`Median error ${result.medianError.toFixed(0)}, 80% within ${result.p80Error.toFixed(0)}`);
