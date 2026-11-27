import type { RemoteGame } from '#lib/import/remote.js';

/**
 * Patterns across many games that need no engine (plan section 6.5, instant section).
 * Every number here is counted from the player's own games.
 */
export type Ending = 'checkmate' | 'resignation' | 'time' | 'draw' | 'abandoned' | 'other';

export type PlayerGame = {
	game: RemoteGame;
	colour: 'white' | 'black';
	/** 1 win, 0.5 draw, 0 loss. */
	points: 1 | 0.5 | 0;
	myRating?: number;
	oppRating?: number;
	opening: string;
	ending: Ending;
	/** null when the game had no clock data. */
	timeTrouble: boolean | null;
};

const header = (pgn: string, key: string) => pgn.match(new RegExp(`\\[${key} "([^"]*)"\\]`))?.[1];

const FAMILY_END = ['Opening', 'Defense', 'Defence', 'Game', 'Gambit', 'Attack', 'System'];

/** The opening family: "Sicilian Defense" rather than every variation. */
export function openingFamily(pgn: string): string {
	const lichess = header(pgn, 'Opening');
	let words: string[] | null = null;
	if (lichess && lichess !== '?') words = lichess.split(':')[0].trim().split(/\s+/);
	const url = header(pgn, 'ECOUrl');
	if (!words && url) {
		const slug = url.split('/openings/')[1] ?? '';
		words = [];
		for (const t of slug.split('-')) {
			if (/\d/.test(t)) break;
			words.push(t);
		}
	}
	if (words && words.length) {
		const end = words.findIndex((w) => FAMILY_END.includes(w));
		return (end >= 0 ? words.slice(0, end + 1) : words.slice(0, 3)).join(' ').replace(/'/g, '’');
	}
	const eco = header(pgn, 'ECO');
	return eco ? `ECO ${eco}` : 'Unknown opening';
}

export function endingOf(g: RemoteGame): Ending {
	if (g.status) {
		const map: Record<string, Ending> = {
			mate: 'checkmate',
			resign: 'resignation',
			outoftime: 'time',
			timeout: 'abandoned',
			draw: 'draw',
			stalemate: 'draw'
		};
		return map[g.status] ?? 'other';
	}
	const t = (header(g.pgn, 'Termination') ?? '').toLowerCase();
	if (t.includes('checkmate')) return 'checkmate';
	if (t.includes('resignation')) return 'resignation';
	if (t.includes('abandon')) return 'abandoned';
	if (t.includes('drawn') || t.includes('draw')) return 'draw';
	if (t.includes('on time') || t.includes('time')) return 'time';
	return 'other';
}

function clockSeconds(s: string): number {
	const parts = s.split(':').map(Number);
	return parts.reduce((acc, p) => acc * 60 + p, 0);
}

/** Did the player get down to their last tenth of the clock (or ten seconds)? */
export function timeTrouble(pgn: string, colour: 'white' | 'black'): boolean | null {
	const tc = header(pgn, 'TimeControl');
	if (!tc || tc === '-' || tc.includes('/')) return null;
	const base = Number(tc.split('+')[0]);
	if (!Number.isFinite(base) || base <= 0) return null;
	const clocks = [...pgn.matchAll(/\[%clk ([0-9:.]+)\]/g)].map((m) => clockSeconds(m[1]));
	if (!clocks.length) return null;
	const mine = clocks.filter((_, i) => (i % 2 === 0) === (colour === 'white'));
	if (!mine.length) return null;
	return Math.min(...mine) <= Math.max(10, base * 0.1);
}

export function toPlayerGames(games: RemoteGame[]): PlayerGame[] {
	const out: PlayerGame[] = [];
	for (const g of games) {
		const me = g.owner.toLowerCase();
		const colour =
			g.white.name.toLowerCase() === me
				? 'white'
				: g.black.name.toLowerCase() === me
					? 'black'
					: null;
		if (!colour || g.result === '*') continue;
		const points: PlayerGame['points'] =
			g.result === '1/2-1/2' ? 0.5 : (g.result === '1-0') === (colour === 'white') ? 1 : 0;
		out.push({
			game: g,
			colour,
			points,
			myRating: colour === 'white' ? g.white.rating : g.black.rating,
			oppRating: colour === 'white' ? g.black.rating : g.white.rating,
			opening: openingFamily(g.pgn),
			ending: endingOf(g),
			timeTrouble: timeTrouble(g.pgn, colour)
		});
	}
	return out;
}

export type Tally = { n: number; score: number; wins: number; draws: number; losses: number };

export function tally(games: PlayerGame[]): Tally {
	const wins = games.filter((g) => g.points === 1).length;
	const draws = games.filter((g) => g.points === 0.5).length;
	const losses = games.length - wins - draws;
	const score = games.length ? ((wins + draws / 2) / games.length) * 100 : 0;
	return { n: games.length, score, wins, draws, losses };
}

export type InstantStats = {
	overall: Tally;
	white: Tally;
	black: Tally;
	openings: (Tally & { name: string; colour: 'white' | 'black' })[];
	timeClasses: (Tally & { name: string })[];
	vsRating: { higher: Tally; similar: Tally; lower: Tally };
	endings: { ending: Ending; won: number; lost: number; drawn: number }[];
	clock: {
		withClock: number;
		timeTrouble: number;
		lostOnTime: number;
		troubleScore: number | null;
	};
	afterLoss: Tally;
};

function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
	const m = new Map<string, T[]>();
	for (const i of items) {
		const k = key(i);
		const arr = m.get(k);
		if (arr) arr.push(i);
		else m.set(k, [i]);
	}
	return m;
}

export function instantStats(games: PlayerGame[]): InstantStats {
	const byTime = [...games].sort((a, b) => a.game.playedAt - b.game.playedAt);
	const afterLoss = byTime.filter((_, i) => i > 0 && byTime[i - 1].points === 0);

	const openings = [...groupBy(games, (g) => `${g.colour}|${g.opening}`).entries()].map(
		([k, list]) => {
			const [colour, name] = k.split('|');
			return { name, colour: colour as 'white' | 'black', ...tally(list) };
		}
	);

	const rated = games.filter((g) => g.myRating && g.oppRating);
	const diff = (g: PlayerGame) => (g.oppRating ?? 0) - (g.myRating ?? 0);

	const endingKinds: Ending[] = ['checkmate', 'resignation', 'time', 'draw', 'abandoned', 'other'];
	const withClock = games.filter((g) => g.timeTrouble !== null);
	const trouble = withClock.filter((g) => g.timeTrouble);

	return {
		overall: tally(games),
		white: tally(games.filter((g) => g.colour === 'white')),
		black: tally(games.filter((g) => g.colour === 'black')),
		openings: openings.sort((a, b) => b.n - a.n),
		timeClasses: [...groupBy(games, (g) => g.game.timeClass).entries()]
			.map(([name, list]) => ({ name, ...tally(list) }))
			.sort((a, b) => b.n - a.n),
		vsRating: {
			higher: tally(rated.filter((g) => diff(g) >= 100)),
			similar: tally(rated.filter((g) => Math.abs(diff(g)) < 100)),
			lower: tally(rated.filter((g) => diff(g) <= -100))
		},
		endings: endingKinds
			.map((ending) => {
				const list = games.filter((g) => g.ending === ending);
				return {
					ending,
					won: list.filter((g) => g.points === 1).length,
					lost: list.filter((g) => g.points === 0).length,
					drawn: list.filter((g) => g.points === 0.5).length
				};
			})
			.filter((e) => e.won + e.lost + e.drawn > 0),
		clock: {
			withClock: withClock.length,
			timeTrouble: trouble.length,
			lostOnTime: games.filter((g) => g.ending === 'time' && g.points === 0).length,
			troubleScore: trouble.length ? tally(trouble).score : null
		},
		afterLoss: tally(afterLoss)
	};
}
