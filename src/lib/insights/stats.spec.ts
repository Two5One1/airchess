import { describe, expect, it } from 'vitest';
import type { RemoteGame } from '#lib/import/remote.js';
import { endingOf, instantStats, openingFamily, timeTrouble, toPlayerGames } from './stats';

function game(over: Partial<RemoteGame> & { pgn: string }): RemoteGame {
	return {
		source: 'chesscom',
		sourceId: Math.random().toString(),
		url: '',
		white: { name: 'me', rating: 1200 },
		black: { name: 'them', rating: 1200 },
		result: '1-0',
		playedAt: 0,
		timeClass: 'blitz',
		rated: true,
		owner: 'me',
		...over
	};
}

describe('openingFamily', () => {
	it('reads Lichess opening names', () => {
		expect(openingFamily('[Opening "Sicilian Defense: Alapin Variation"]')).toBe(
			'Sicilian Defense'
		);
	});

	it('reads Chess.com opening links', () => {
		expect(
			openingFamily(
				'[ECOUrl "https://www.chess.com/openings/Italian-Game-Two-Knights-Defense-4.d3"]'
			)
		).toBe('Italian Game');
		expect(
			openingFamily('[ECOUrl "https://www.chess.com/openings/Queens-Pawn-Opening-1...d5"]')
		).toBe('Queens Pawn Opening');
	});

	it('falls back to the ECO code', () => {
		expect(openingFamily('[ECO "C20"]')).toBe('ECO C20');
	});
});

describe('endings and clocks', () => {
	it('reads how a game ended', () => {
		expect(endingOf(game({ pgn: '[Termination "them won by checkmate"]' }))).toBe('checkmate');
		expect(endingOf(game({ pgn: '[Termination "me won on time"]' }))).toBe('time');
		expect(endingOf(game({ pgn: '[Termination "Game drawn by repetition"]' }))).toBe('draw');
		expect(endingOf(game({ pgn: '', status: 'resign' }))).toBe('resignation');
	});

	it('spots time trouble from clock comments', () => {
		const pgn =
			'[TimeControl "300+0"]\n1. e4 {[%clk 0:04:58]} e5 {[%clk 0:04:59]} 2. Nf3 {[%clk 0:00:08]} Nc6 {[%clk 0:03:00]}';
		expect(timeTrouble(pgn, 'white')).toBe(true);
		expect(timeTrouble(pgn, 'black')).toBe(false);
		expect(timeTrouble('[TimeControl "1/86400"]', 'white')).toBeNull();
	});
});

describe('instantStats', () => {
	it('scores colours, openings and games after a loss', () => {
		const games = toPlayerGames([
			game({ pgn: '[Opening "French Defense"]', result: '0-1', playedAt: 1 }),
			game({ pgn: '[Opening "French Defense"]', result: '0-1', playedAt: 2 }),
			game({ pgn: '[Opening "French Defense"]', result: '1-0', playedAt: 3 }),
			game({
				pgn: '[Opening "Caro-Kann Defense"]',
				white: { name: 'them', rating: 1500 },
				black: { name: 'me', rating: 1200 },
				result: '1/2-1/2',
				playedAt: 4
			})
		]);
		const s = instantStats(games);
		expect(s.overall).toMatchObject({ n: 4, wins: 1, draws: 1, losses: 2 });
		expect(s.white.n).toBe(3);
		expect(s.black.score).toBe(50);
		expect(s.openings[0]).toMatchObject({ name: 'French Defense', colour: 'white', n: 3, wins: 1 });
		// Games 2 and 3 came straight after losses.
		expect(s.afterLoss.n).toBe(2);
		expect(s.vsRating.higher.n).toBe(1);
	});
});
