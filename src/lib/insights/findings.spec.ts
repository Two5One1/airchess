import { describe, expect, it } from 'vitest';
import type { RemoteGame } from '#lib/import/remote.js';
import { instantStats, toPlayerGames } from './stats';
import { findings } from './findings';
import type { GameScan } from './scan';

let n = 0;
function game(over: Partial<RemoteGame>): RemoteGame {
	n++;
	return {
		source: 'lichess',
		sourceId: `g${n}`,
		url: '',
		pgn: '[Opening "French Defense"]',
		white: { name: 'me', rating: 1500 },
		black: { name: 'them', rating: 1500 },
		result: '1-0',
		playedAt: n,
		timeClass: 'blitz',
		rated: true,
		owner: 'me',
		...over
	};
}

describe('findings', () => {
	it('only claims what the games show, with enough games behind it', () => {
		const few = toPlayerGames([game({ result: '0-1' }), game({ result: '0-1' })]);
		expect(findings(instantStats(few), few, new Map())).toEqual([]);
	});

	it('names a weak opening with the real count', () => {
		const list = [
			...Array.from({ length: 5 }, () =>
				game({ pgn: '[Opening "French Defense"]', result: '0-1' })
			),
			...Array.from({ length: 5 }, () => game({ pgn: '[Opening "Italian Game"]', result: '1-0' }))
		];
		const games = toPlayerGames(list);
		const f = findings(instantStats(games), games, new Map());
		expect(f.find((x) => x.id === 'worst-opening')?.text).toBe(
			'Your weakest opening is the French Defense as White: you lost 5 of 5 games with it.'
		);
		expect(f.find((x) => x.id === 'best-opening')?.text).toContain(
			'Italian Game as White: 100% from 5 games'
		);
	});

	it('reports where blunders happen once enough games are scanned', () => {
		const list = Array.from({ length: 12 }, () => game({}));
		const games = toPlayerGames(list);
		const scans = new Map<string, GameScan>(
			games.map((g, i) => [
				g.game.sourceId,
				{
					id: g.game.sourceId,
					accuracy: 80,
					hadWinning: false,
					usedEngine: true,
					errors:
						i < 6 ? [{ ply: 41, label: 'blunder', phase: 'endgame', kind: 'hanging-piece' }] : []
				}
			])
		);
		const f = findings(instantStats(games), games, scans);
		expect(f.find((x) => x.id === 'blunder-phase')?.text).toBe(
			'6 of your 6 blunders came in the endgame.'
		);
		expect(f.find((x) => x.id === 'mistake-kind')?.text).toContain(
			'leaving a piece where it can be taken: it happened 6 times in 12 games'
		);
	});
});
