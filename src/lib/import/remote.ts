/**
 * Fetches a player's recent games straight from Chess.com's and Lichess's public APIs.
 * Both allow requests from the browser, so nothing passes through an AirChess server.
 */
export type RemoteGame = {
	source: 'chesscom' | 'lichess';
	sourceId: string;
	url: string;
	pgn: string;
	white: { name: string; rating?: number };
	black: { name: string; rating?: number };
	result: string;
	playedAt: number;
	timeClass: string;
	rated: boolean;
	/** The username these games were fetched for. */
	owner: string;
	/** How the game ended, as Lichess reports it (mate, resign, outoftime, draw…). Chess.com puts it in the PGN. */
	status?: string;
};

export class ImportError extends Error {
	constructor(
		message: string,
		readonly kind: 'not-found' | 'no-games' | 'network' | 'rate' | 'other'
	) {
		super(message);
	}
}

const USERNAME = /^[A-Za-z0-9_-]{2,30}$/;

export function checkUsername(name: string): string {
	const n = name.trim();
	if (!USERNAME.test(n)) {
		throw new ImportError(
			'Usernames are 2 to 30 letters, numbers, dashes or underscores.',
			'other'
		);
	}
	return n;
}

async function get(url: string, init?: RequestInit): Promise<Response> {
	try {
		return await fetch(url, init);
	} catch {
		throw new ImportError(
			'Could not connect. Check your internet connection and try again.',
			'network'
		);
	}
}

function resultFromPgn(pgn: string): string {
	return pgn.match(/\[Result "([^"]+)"\]/)?.[1] ?? '*';
}

type ChessComGame = {
	url: string;
	uuid?: string;
	pgn?: string;
	end_time: number;
	rated: boolean;
	rules: string;
	time_class: string;
	white: { username: string; rating?: number };
	black: { username: string; rating?: number };
};

/** Recent standard-chess games for a Chess.com player, newest first. */
export async function fetchChessComGames(username: string, max = 40): Promise<RemoteGame[]> {
	const user = checkUsername(username).toLowerCase();
	const res = await get(`https://api.chess.com/pub/player/${user}/games/archives`);
	if (res.status === 404)
		throw new ImportError(`No Chess.com player called ${username.trim()}.`, 'not-found');
	if (res.status === 429)
		throw new ImportError('Chess.com asked AirChess to slow down. Try again in a minute.', 'rate');
	if (!res.ok)
		throw new ImportError(
			'Chess.com did not answer. Try again, or paste the PGN instead.',
			'other'
		);
	const { archives } = (await res.json()) as { archives: string[] };
	const out: RemoteGame[] = [];
	// Newest month first; enough months to fill `max`, up to a year back.
	for (const archive of [...archives].reverse().slice(0, max > 40 ? 12 : 3)) {
		const r = await get(archive);
		if (!r.ok) break;
		const { games } = (await r.json()) as { games: ChessComGame[] };
		for (const g of [...games].reverse()) {
			if (g.rules !== 'chess' || !g.pgn) continue;
			out.push({
				source: 'chesscom',
				sourceId: g.uuid ?? g.url,
				url: g.url,
				pgn: g.pgn,
				white: { name: g.white.username, rating: g.white.rating },
				black: { name: g.black.username, rating: g.black.rating },
				result: resultFromPgn(g.pgn),
				playedAt: g.end_time * 1000,
				timeClass: g.time_class,
				rated: g.rated,
				owner: user
			});
			if (out.length >= max) return out;
		}
	}
	if (!out.length)
		throw new ImportError(
			`${username.trim()} has no recent public games on Chess.com.`,
			'no-games'
		);
	return out;
}

type LichessGame = {
	id: string;
	rated: boolean;
	variant: string;
	speed: string;
	createdAt: number;
	lastMoveAt?: number;
	status?: string;
	players: {
		white: { user?: { name: string }; rating?: number; aiLevel?: number };
		black: { user?: { name: string }; rating?: number; aiLevel?: number };
	};
	pgn: string;
};

const playerName = (p: LichessGame['players']['white']) =>
	p.user?.name ?? (p.aiLevel ? `Stockfish level ${p.aiLevel}` : 'Anonymous');

/** Recent standard games for a Lichess player, newest first, with Lichess's own evaluations when it has them. */
export async function fetchLichessGames(username: string, max = 40): Promise<RemoteGame[]> {
	const user = checkUsername(username);
	const params = new URLSearchParams({
		max: String(max),
		pgnInJson: 'true',
		evals: 'true',
		clocks: 'true',
		opening: 'true',
		perfType: 'ultraBullet,bullet,blitz,rapid,classical,correspondence'
	});
	const res = await get(
		`https://lichess.org/api/games/user/${encodeURIComponent(user)}?${params}`,
		{
			headers: { Accept: 'application/x-ndjson' }
		}
	);
	if (res.status === 404) throw new ImportError(`No Lichess player called ${user}.`, 'not-found');
	if (res.status === 429)
		throw new ImportError('Lichess asked AirChess to slow down. Try again in a minute.', 'rate');
	if (!res.ok)
		throw new ImportError('Lichess did not answer. Try again, or paste the PGN instead.', 'other');
	const text = await res.text();
	const games = text
		.split('\n')
		.filter((l) => l.trim())
		.map((l) => JSON.parse(l) as LichessGame)
		.filter((g) => g.variant === 'standard' || g.variant === 'fromPosition');
	if (!games.length)
		throw new ImportError(`${user} has no recent public games on Lichess.`, 'no-games');
	return games.map((g) => ({
		source: 'lichess',
		sourceId: g.id,
		url: `https://lichess.org/${g.id}`,
		pgn: g.pgn,
		white: { name: playerName(g.players.white), rating: g.players.white.rating },
		black: { name: playerName(g.players.black), rating: g.players.black.rating },
		result: resultFromPgn(g.pgn),
		playedAt: g.lastMoveAt ?? g.createdAt,
		timeClass: g.speed,
		rated: g.rated,
		owner: user.toLowerCase(),
		status: g.status
	}));
}
