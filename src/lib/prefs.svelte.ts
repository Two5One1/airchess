/**
 * Small display preferences, kept in localStorage so the board draws correctly on first paint.
 * Larger data (games, reviews, progress) lives in IndexedDB, see db.ts.
 */
export type BoardColours = 'sky' | 'green' | 'brown' | 'grey' | 'contrast';

export const BOARD_COLOURS: { id: BoardColours; name: string }[] = [
	{ id: 'sky', name: 'Sky (AirChess)' },
	{ id: 'green', name: 'Classic green' },
	{ id: 'brown', name: 'Classic brown' },
	{ id: 'grey', name: 'Plain grey' },
	{ id: 'contrast', name: 'High contrast' }
];

export type PieceSetInfo = { id: string; name: string; author: string; licence: string };

/** Only sets that are actually in static/pieces/ are listed. */
export const PIECE_SETS: PieceSetInfo[] = [
	{ id: 'airchess', name: 'AirChess', author: 'AirChess', licence: 'GPL-3.0, part of AirChess' },
	{
		id: 'cburnett',
		name: 'Classic (Cburnett)',
		author: 'Colin M.L. Burnett',
		licence: 'GPLv2+, BSD or GFDL, as published with Chessground'
	}
];

const KEY = 'airchess:prefs';
const isBrowser = typeof window !== 'undefined';

export type ReviewDepth = 'quick' | 'standard' | 'deep';

export const REVIEW_DEPTH_OPTIONS: { id: ReviewDepth; name: string; hint: string }[] = [
	{ id: 'quick', name: 'Quick', hint: 'Fastest, good for phones. Engine depth 12.' },
	{ id: 'standard', name: 'Standard', hint: 'A good balance. Engine depth 16.' },
	{ id: 'deep', name: 'Deep', hint: 'Most accurate, takes several times longer. Engine depth 20.' }
];

type Stored = {
	board: BoardColours;
	pieces: string;
	coordinates: boolean;
	reviewDepth: ReviewDepth;
};
const DEFAULTS: Stored = {
	board: 'sky',
	pieces: 'airchess',
	coordinates: true,
	reviewDepth: 'standard'
};

function read(): Stored {
	if (!isBrowser) return DEFAULTS;
	try {
		const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
		return {
			board: BOARD_COLOURS.some((b) => b.id === v.board) ? v.board : DEFAULTS.board,
			pieces: PIECE_SETS.some((p) => p.id === v.pieces) ? v.pieces : DEFAULTS.pieces,
			coordinates: typeof v.coordinates === 'boolean' ? v.coordinates : DEFAULTS.coordinates,
			reviewDepth: REVIEW_DEPTH_OPTIONS.some((o) => o.id === v.reviewDepth)
				? v.reviewDepth
				: DEFAULTS.reviewDepth
		};
	} catch {
		return DEFAULTS;
	}
}

class Prefs {
	#s = $state<Stored>(read());

	get board() {
		return this.#s.board;
	}
	set board(v: BoardColours) {
		this.#s.board = v;
		this.#save();
	}

	get pieces() {
		return this.#s.pieces;
	}
	set pieces(v: string) {
		this.#s.pieces = v;
		this.#save();
	}

	get coordinates() {
		return this.#s.coordinates;
	}
	set coordinates(v: boolean) {
		this.#s.coordinates = v;
		this.#save();
	}

	get reviewDepth() {
		return this.#s.reviewDepth;
	}
	set reviewDepth(v: ReviewDepth) {
		this.#s.reviewDepth = v;
		this.#save();
	}

	apply() {
		if (!isBrowser) return;
		document.documentElement.dataset.board = this.#s.board;
	}

	/** Re-read after a backup import or a reset. */
	reload() {
		this.#s = read();
		this.apply();
	}

	#save() {
		localStorage.setItem(KEY, JSON.stringify(this.#s));
		this.apply();
	}
}

export const prefs = new Prefs();
