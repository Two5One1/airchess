import { parsePgn } from 'chessops/pgn';
import { db, requestPersistence, stamp, type GameRecord, type GameSource } from './db.js';
import type { RemoteGame } from './import/remote.js';
import type { ReviewRecord } from './review/types.js';

/**
 * A game from Chess.com or Lichess gets an id made from its id there, so two devices that fetch
 * the same game separately still end up with one record once they sync.
 */
export function remoteGameId(g: Pick<RemoteGame, 'source' | 'sourceId'>): string {
	return `${g.source}-${g.sourceId.replace(/[^A-Za-z0-9-]/g, '')}`;
}

function remoteRecord(g: RemoteGame): GameRecord {
	const now = Date.now();
	return {
		id: remoteGameId(g),
		createdAt: now,
		updatedAt: now,
		source: g.source,
		sourceId: g.sourceId,
		url: g.url,
		pgn: g.pgn,
		white: g.white.name,
		black: g.black.name,
		whiteRating: g.white.rating,
		blackRating: g.black.rating,
		result: g.result,
		playedAt: g.playedAt,
		timeClass: g.timeClass,
		owner: g.owner
	};
}

/** Saves a game fetched from Chess.com or Lichess. The same game is never stored twice. */
export async function saveRemoteGame(g: RemoteGame): Promise<string> {
	const existing = await db.games.where('sourceId').equals(g.sourceId).first();
	if (existing) return existing.id;
	const rec = remoteRecord(g);
	await db.games.put(rec);
	requestPersistence().catch(() => {});
	return rec.id;
}

/** Saves the games that are not stored yet and returns the ids of the ones it added. */
export async function saveRemoteGames(list: RemoteGame[]): Promise<string[]> {
	if (!list.length) return [];
	const known = await db.games
		.where('sourceId')
		.anyOf(list.map((g) => g.sourceId))
		.toArray();
	const seen = new Set(known.map((g) => g.sourceId));
	const fresh: GameRecord[] = [];
	for (const g of list) {
		if (seen.has(g.sourceId)) continue;
		seen.add(g.sourceId);
		fresh.push(remoteRecord(g));
	}
	if (fresh.length) {
		await db.games.bulkPut(fresh);
		requestPersistence().catch(() => {});
	}
	return fresh.map((r) => r.id);
}

function headerDate(headers: Map<string, string>): number | undefined {
	const d = headers.get('UTCDate') ?? headers.get('Date');
	if (!d || d.includes('?')) return undefined;
	const t = Date.parse(d.replace(/\./g, '-'));
	return Number.isNaN(t) ? undefined : t;
}

/** Saves a game from PGN text (pasted, uploaded, played against a bot, or from the analysis board). */
export async function savePgnGame(pgn: string, source: GameSource = 'pgn'): Promise<string> {
	const game = parsePgn(pgn)[0];
	const h = game?.headers ?? new Map<string, string>();
	const rating = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : undefined);
	const rec = stamp<Omit<GameRecord, 'id' | 'createdAt' | 'updatedAt'>>({
		source,
		pgn,
		white: h.get('White') && h.get('White') !== '?' ? h.get('White')! : 'White',
		black: h.get('Black') && h.get('Black') !== '?' ? h.get('Black')! : 'Black',
		whiteRating: rating(h.get('WhiteElo')),
		blackRating: rating(h.get('BlackElo')),
		result: h.get('Result') ?? '*',
		playedAt: headerDate(h)
	});
	await db.games.put(rec);
	requestPersistence().catch(() => {});
	return rec.id;
}

export type GameSummary = GameRecord & {
	review?: Pick<ReviewRecord, 'accuracy' | 'complete' | 'updatedAt' | 'counts'>;
};

/** All saved games, newest activity first, with their review summary when they have one. */
export async function listGames(): Promise<GameSummary[]> {
	const [games, reviews] = await Promise.all([db.games.toArray(), db.reviews.toArray()]);
	const byId = new Map(reviews.map((r) => [r.id, r]));
	// Games imported on two devices before sync was turned on can exist twice under different
	// ids. Show one: the reviewed copy, or else the newer one.
	const best = new Map<string, GameRecord>();
	for (const g of games) {
		if (!g.sourceId) continue;
		const other = best.get(g.sourceId);
		const score = (x: GameRecord) => (byId.has(x.id) ? 1 : 0) * 1e15 + x.updatedAt;
		if (!other || score(g) > score(other)) best.set(g.sourceId, g);
	}
	return games
		.filter((g) => !g.sourceId || best.get(g.sourceId) === g)
		.map((g): GameSummary => {
			const r = byId.get(g.id);
			return r
				? {
						...g,
						review: {
							accuracy: r.accuracy,
							complete: r.complete,
							updatedAt: r.updatedAt,
							counts: r.counts
						}
					}
				: g;
		})
		.sort((a, b) => (b.review?.updatedAt ?? b.updatedAt) - (a.review?.updatedAt ?? a.updatedAt));
}

export async function deleteGame(
	id: string
): Promise<{ game?: GameRecord; review?: ReviewRecord }> {
	const [game, review] = await Promise.all([db.games.get(id), db.reviews.get(id)]);
	await db.transaction('rw', db.games, db.reviews, async () => {
		await db.games.delete(id);
		await db.reviews.delete(id);
	});
	return { game, review };
}

/** Puts back a game deleted a moment ago (the undo button). */
export async function restoreGame(saved: { game?: GameRecord; review?: ReviewRecord }) {
	await db.transaction('rw', db.games, db.reviews, async () => {
		if (saved.game) await db.games.put(saved.game);
		if (saved.review) await db.reviews.put(saved.review);
	});
}

export function resultText(g: Pick<GameRecord, 'result'>): string {
	if (g.result === '1-0') return 'White won';
	if (g.result === '0-1') return 'Black won';
	if (g.result === '1/2-1/2') return 'Draw';
	return 'Unfinished';
}
