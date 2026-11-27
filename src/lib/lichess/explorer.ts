/**
 * Lichess opening explorer. The Masters database answers without signing in; the database of
 * Lichess players' games needs a Lichess token (see auth.ts).
 */
const EXPLORER = 'https://explorer.lichess.ovh';

export type ExplorerSource = 'masters' | 'lichess';

export type ExplorerMove = {
	uci: string;
	san: string;
	white: number;
	draws: number;
	black: number;
	averageRating?: number;
	/** The named opening this move leads to, when it has a name. */
	opening?: { eco: string; name: string } | null;
};

export type ExplorerResult = {
	white: number;
	draws: number;
	black: number;
	moves: ExplorerMove[];
	opening: { eco: string; name: string } | null;
};

export class ExplorerError extends Error {
	constructor(
		message: string,
		readonly kind: 'auth' | 'rate' | 'network' | 'other'
	) {
		super(message);
	}
}

const cache = new Map<string, ExplorerResult>();

export async function explore(
	source: ExplorerSource,
	fen: string,
	token: string | null,
	signal?: AbortSignal
): Promise<ExplorerResult> {
	const params = new URLSearchParams({ fen, moves: '12', topGames: '0', recentGames: '0' });
	if (source === 'lichess') {
		params.set('variant', 'standard');
		params.set('speeds', 'blitz,rapid,classical');
		params.set('ratings', '1600,1800,2000,2200,2500');
	}
	const url = `${EXPLORER}/${source}?${params}`;
	const hit = cache.get(url);
	if (hit) return hit;

	let res: Response;
	try {
		res = await fetch(url, {
			signal,
			headers: token ? { Authorization: `Bearer ${token}` } : undefined
		});
	} catch (e) {
		if ((e as Error).name === 'AbortError') throw e;
		throw new ExplorerError(
			'Could not reach the Lichess explorer. Check your connection.',
			'network'
		);
	}
	if (res.status === 401) {
		throw new ExplorerError('Lichess needs you to connect your account for this database.', 'auth');
	}
	if (res.status === 429) {
		throw new ExplorerError('Lichess asked AirChess to slow down. Try again in a minute.', 'rate');
	}
	if (!res.ok) throw new ExplorerError('The Lichess explorer is not answering right now.', 'other');
	const data = (await res.json()) as ExplorerResult;
	cache.set(url, data);
	return data;
}
