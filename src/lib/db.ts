import Dexie, { type EntityTable } from 'dexie';
import type { ReviewRecord } from './review/types.js';

/**
 * Everything a player creates is stored here, in the browser's IndexedDB.
 * Every record carries an id and created/updated times so optional sync can be added later
 * without changing how data is stored (plan section 8).
 */
export type Stamped = { id: string; createdAt: number; updatedAt: number };

export type GameSource = 'chesscom' | 'lichess' | 'pgn' | 'bot' | 'analysis';

export type GameRecord = Stamped & {
	source: GameSource;
	/** Id of the game on Chess.com or Lichess, used to avoid importing it twice. */
	sourceId?: string;
	url?: string;
	pgn: string;
	white: string;
	black: string;
	whiteRating?: number;
	blackRating?: number;
	result: string;
	playedAt?: number;
	timeClass?: string;
	/** The player this game was imported for, when imported by username. */
	owner?: string;
};

/** Small records keyed by name: progress, personal bests, the Lichess token. */
export type KeyValue = { key: string; value: unknown; updatedAt: number };

/** One attempt at a rated puzzle. */
export type PuzzleAttempt = {
	/** Lichess puzzle id. */
	id: string;
	solved: boolean;
	puzzleRating: number;
	ratingBefore: number;
	ratingAfter: number;
	themes: string[];
	updatedAt: number;
};

export class AirChessDB extends Dexie {
	games!: EntityTable<GameRecord, 'id'>;
	kv!: EntityTable<KeyValue, 'key'>;
	reviews!: EntityTable<ReviewRecord, 'id'>;
	puzzles!: EntityTable<PuzzleAttempt, 'id'>;

	constructor() {
		super('airchess');
		this.version(1).stores({
			games: 'id, source, sourceId, updatedAt, playedAt, owner',
			kv: 'key'
		});
		// Version 2 adds game reviews, keyed by the game's id.
		this.version(2).stores({
			games: 'id, source, sourceId, updatedAt, playedAt, owner',
			kv: 'key',
			reviews: 'id, updatedAt'
		});
		// Version 3 adds the puzzle history.
		this.version(3).stores({
			games: 'id, source, sourceId, updatedAt, playedAt, owner',
			kv: 'key',
			reviews: 'id, updatedAt',
			puzzles: 'id, updatedAt'
		});
	}
}

export const db = new AirChessDB();

export function newId(): string {
	return crypto.randomUUID();
}

export function stamp<T extends object>(data: T, existing?: Stamped): T & Stamped {
	const now = Date.now();
	return {
		...data,
		id: existing?.id ?? newId(),
		createdAt: existing?.createdAt ?? now,
		updatedAt: now
	};
}

/** Ask the browser not to clear AirChess data when space runs low. Safe to call repeatedly. */
export async function requestPersistence(): Promise<boolean> {
	if (!navigator.storage?.persist) return false;
	if (await navigator.storage.persisted()) return true;
	return navigator.storage.persist();
}
