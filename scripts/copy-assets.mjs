// Copies third-party runtime files out of node_modules into static/, so they ship with the site
// at fixed addresses and always match the installed package versions.
//  - Stockfish lite builds (single-threaded and multi-threaded) into static/engine/
//  - The classic cburnett piece set, embedded in Chessground's CSS, into static/pieces/cburnett/
// Run automatically before dev and build.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = join(root, 'node_modules');

// Engine
const engineOut = join(root, 'static', 'engine');
mkdirSync(engineOut, { recursive: true });
const sfVersion = JSON.parse(readFileSync(join(nm, 'stockfish', 'package.json'), 'utf8')).version;
const major = sfVersion.split('.')[0];
for (const flavour of ['lite-single', 'lite']) {
	for (const ext of ['js', 'wasm']) {
		const name = `stockfish-${major}-${flavour}.${ext}`;
		// Copied under a stable name so app code does not change when Stockfish updates.
		copyFileSync(join(nm, 'stockfish', 'bin', name), join(engineOut, `stockfish-${flavour}.${ext}`));
	}
}
writeFileSync(join(engineOut, 'VERSION'), `Stockfish.js ${sfVersion}\n`);

// Classic pieces
const css = readFileSync(join(nm, 'chessground', 'assets', 'chessground.cburnett.css'), 'utf8');
const piecesOut = join(root, 'static', 'pieces', 'cburnett');
mkdirSync(piecesOut, { recursive: true });
const ROLE = { pawn: 'P', knight: 'N', bishop: 'B', rook: 'R', queen: 'Q', king: 'K' };
const re = /piece\.(\w+)\.(white|black)\s*\{\s*background-image:\s*url\('data:image\/svg\+xml;base64,([^']+)'\)/g;
let count = 0;
for (const m of css.matchAll(re)) {
	const [, role, colour, b64] = m;
	const file = `${colour === 'white' ? 'w' : 'b'}${ROLE[role]}.svg`;
	writeFileSync(join(piecesOut, file), Buffer.from(b64, 'base64'));
	count++;
}
if (count !== 12) throw new Error(`Expected 12 cburnett pieces, found ${count}`);

console.log(`Assets ready: Stockfish ${sfVersion} lite builds, ${count} cburnett pieces.`);
