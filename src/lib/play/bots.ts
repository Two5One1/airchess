export type BotId =
	'breeze' | 'drizzle' | 'gust' | 'squall' | 'gale' | 'tempest' | 'cyclone' | 'hurricane';

export type BotStyle = 'balanced' | 'aggressive' | 'solid';

/**
 * How a bot plays (plan section 7.7). Strength comes from search depth and how far it strays
 * from the best move; style changes which nearly-equal moves it prefers.
 */
export type BotParams = {
	depth: number;
	/** Candidate moves considered. */
	lines: number;
	/** Randomness in centipawns: higher means more often a weaker candidate. */
	temperature: number;
	/** Chance of a human-style oversight: a random legal move instead of a considered one. */
	oversight: number;
	style: BotStyle;
	/** Full strength: just the engine's best move, given this many milliseconds. */
	fullStrengthMs?: number;
};

export type Bot = {
	id: BotId;
	name: string;
	/** AirChess's own rough guess, not yet tuned by testing. Not a Chess.com or Lichess rating. */
	rating: number | null;
	style: string;
	params: BotParams;
};

export const BOTS: Bot[] = [
	{
		id: 'breeze',
		name: 'Breeze',
		rating: 400,
		style: 'Still learning the moves. Often misses what is under attack.',
		params: { depth: 3, lines: 8, temperature: 260, oversight: 0.3, style: 'balanced' }
	},
	{
		id: 'drizzle',
		name: 'Drizzle',
		rating: 700,
		style: 'Careful and slow. Prefers quiet moves to trades.',
		params: { depth: 5, lines: 6, temperature: 160, oversight: 0.15, style: 'solid' }
	},
	{
		id: 'gust',
		name: 'Gust',
		rating: 1000,
		style: 'Likes to attack, sometimes too early. Goes for checks and captures.',
		params: { depth: 7, lines: 5, temperature: 95, oversight: 0.08, style: 'aggressive' }
	},
	{
		id: 'squall',
		name: 'Squall',
		rating: 1300,
		style: 'Solid and patient. Keeps things safe and waits for your mistakes.',
		params: { depth: 9, lines: 4, temperature: 55, oversight: 0.04, style: 'solid' }
	},
	{
		id: 'gale',
		name: 'Gale',
		rating: 1600,
		style: 'Sharp. Picks checks and captures whenever they are nearly as good.',
		params: { depth: 11, lines: 4, temperature: 32, oversight: 0.015, style: 'aggressive' }
	},
	{
		id: 'tempest',
		name: 'Tempest',
		rating: 1900,
		style: 'Strong and calm. Rarely gives anything away.',
		params: { depth: 13, lines: 3, temperature: 18, oversight: 0, style: 'solid' }
	},
	{
		id: 'cyclone',
		name: 'Cyclone',
		rating: 2300,
		style: 'A strong all-rounder.',
		params: { depth: 16, lines: 3, temperature: 8, oversight: 0, style: 'balanced' }
	},
	{
		id: 'hurricane',
		name: 'Hurricane',
		rating: null,
		style: 'Stockfish at full strength.',
		params: {
			depth: 30,
			lines: 1,
			temperature: 0,
			oversight: 0,
			style: 'balanced',
			fullStrengthMs: 1500
		}
	}
];

/** Settings for the rating slider: blends between the nearest bots. */
export function paramsForRating(rating: number): BotParams {
	const rated = BOTS.filter((b) => b.rating !== null) as (Bot & { rating: number })[];
	if (rating <= rated[0].rating) return { ...rated[0].params };
	const last = rated[rated.length - 1];
	if (rating >= last.rating) return { ...last.params };
	const hi = rated.findIndex((b) => b.rating >= rating);
	const a = rated[hi - 1];
	const b = rated[hi];
	const t = (rating - a.rating) / (b.rating - a.rating);
	const mix = (x: number, y: number) => x + (y - x) * t;
	return {
		depth: Math.round(mix(a.params.depth, b.params.depth)),
		lines: Math.round(mix(a.params.lines, b.params.lines)),
		temperature: mix(a.params.temperature, b.params.temperature),
		oversight: mix(a.params.oversight, b.params.oversight),
		style: 'balanced'
	};
}
