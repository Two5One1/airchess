/**
 * The puzzle set built by scripts/build-puzzles.mjs from the Lichess puzzle database (CC0).
 * Files are grouped by 100-point rating band and loaded only when needed.
 */
export type Puzzle = {
	id: string;
	/** Position before the opponent's last move; the puzzle starts after it. */
	fen: string;
	/** UCI moves: the opponent's move first, then the solution, alternating sides. */
	moves: string[];
	rating: number;
	themes: string[];
};

type Row = [string, string, string, number, string];
export type PuzzleIndex = {
	total: number;
	bands: { band: number; count: number }[];
	themes: { id: string; count: number }[];
};

let indexPromise: Promise<PuzzleIndex> | null = null;
const bandCache = new Map<number, Promise<Puzzle[]>>();

export function loadIndex(): Promise<PuzzleIndex> {
	indexPromise ??= fetch('/puzzles/index.json').then((r) => {
		if (!r.ok) throw new Error('Puzzles could not be loaded.');
		return r.json();
	});
	return indexPromise;
}

export function loadBand(band: number): Promise<Puzzle[]> {
	let p = bandCache.get(band);
	if (!p) {
		p = fetch(`/puzzles/b${band}.json`)
			.then((r) => {
				if (!r.ok) throw new Error('Puzzles could not be loaded.');
				return r.json() as Promise<Row[]>;
			})
			.then((rows) =>
				rows.map(([id, fen, moves, rating, themes]) => ({
					id,
					fen,
					moves: moves.split(' '),
					rating,
					themes: themes.split(' ')
				}))
			);
		p.catch(() => bandCache.delete(band));
		bandCache.set(band, p);
	}
	return p;
}

/**
 * A puzzle near the target rating, optionally of one theme, avoiding ones already played.
 * Looks in the nearest bands first and widens the search if a theme is rare at this level.
 */
export async function pickPuzzle(
	target: number,
	opts: { theme?: string; exclude?: Set<string>; random?: () => number } = {}
): Promise<Puzzle | null> {
	const index = await loadIndex();
	const random = opts.random ?? Math.random;
	const bands = index.bands
		.map((b) => b.band)
		.sort((a, b) => Math.abs(a + 50 - target) - Math.abs(b + 50 - target));
	for (const band of bands.slice(0, 6)) {
		const all = await loadBand(band);
		const fits = all.filter(
			(p) => (!opts.theme || p.themes.includes(opts.theme)) && !opts.exclude?.has(p.id)
		);
		if (fits.length) return fits[Math.floor(random() * fits.length)];
	}
	return null;
}

/** Finds one puzzle again by id, given the rating band it was in. */
export async function puzzleById(id: string, rating: number): Promise<Puzzle | null> {
	const all = await loadBand(Math.floor(rating / 100) * 100);
	return all.find((p) => p.id === id) ?? null;
}

/** The same puzzle for everyone on a given day, around 1500. */
export async function dailyPuzzle(date = new Date()): Promise<Puzzle | null> {
	const key = date.toISOString().slice(0, 10);
	let h = 2166136261;
	for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
	const all = await loadBand(1500);
	return all.length ? all[h % all.length] : null;
}
