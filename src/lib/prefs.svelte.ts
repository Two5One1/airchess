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

export type SoundSetId = 'airchess' | 'classic';

export const SOUND_SETS: { id: SoundSetId; name: string; hint: string }[] = [
	{
		id: 'airchess',
		name: 'AirChess',
		hint: 'Soft taps, a light breeze for captures, gentle chimes'
	},
	{ id: 'classic', name: 'Classic', hint: 'Wooden-board clicks and plain notification tones' }
];

type Stored = {
	board: BoardColours;
	pieces: string;
	coordinates: boolean;
	reviewDepth: ReviewDepth;
	sound: boolean;
	/** 0 to 1. */
	volume: number;
	soundSet: SoundSetId;
};
const DEFAULTS: Stored = {
	board: 'sky',
	pieces: 'airchess',
	coordinates: true,
	reviewDepth: 'standard',
	sound: true,
	volume: 0.7,
	soundSet: 'airchess'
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
				: DEFAULTS.reviewDepth,
			sound: typeof v.sound === 'boolean' ? v.sound : DEFAULTS.sound,
			volume:
				typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 1 ? v.volume : DEFAULTS.volume,
			soundSet: SOUND_SETS.some((s) => s.id === v.soundSet) ? v.soundSet : DEFAULTS.soundSet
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

	get sound() {
		return this.#s.sound;
	}
	set sound(v: boolean) {
		this.#s.sound = v;
		this.#save();
	}

	get volume() {
		return this.#s.volume;
	}
	set volume(v: number) {
		this.#s.volume = Math.min(1, Math.max(0, v));
		this.#save();
	}

	get soundSet() {
		return this.#s.soundSet;
	}
	set soundSet(v: SoundSetId) {
		this.#s.soundSet = v;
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
