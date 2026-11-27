import { describe, expect, it } from 'vitest';
import { chooseMove, scoreForMover, styleBonus } from './choose';
import { BOTS, paramsForRating } from './bots';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function seq(values: number[]) {
	let i = 0;
	return () => values[i++ % values.length];
}

describe('bot move choice', () => {
	it('plays the best candidate at zero temperature', () => {
		const p = { ...BOTS[0].params, temperature: 0, oversight: 0 };
		expect(
			chooseMove(
				START,
				[
					{ uci: 'e2e4', cp: 30 },
					{ uci: 'a2a3', cp: -20 }
				],
				p
			)
		).toBe('e2e4');
	});

	it('mostly prefers better moves, but not always, at higher temperature', () => {
		const p = { ...BOTS[2].params, oversight: 0, style: 'balanced' as const };
		const cands = [
			{ uci: 'e2e4', cp: 40 },
			{ uci: 'a2a3', cp: -60 }
		];
		const picks = Array.from({ length: 400 }, (_, i) =>
			chooseMove(START, cands, p, () => (i + 0.5) / 400)
		);
		const best = picks.filter((m) => m === 'e2e4').length;
		expect(best).toBeGreaterThan(250);
		expect(best).toBeLessThan(400);
	});

	it('only plays legal moves, even on an oversight', () => {
		const p = { ...BOTS[0].params, oversight: 1 };
		for (let i = 0; i < 20; i++) {
			const m = chooseMove(START, [], p, seq([0, i / 20]));
			expect(m).toMatch(/^[a-h][1-8][a-h][1-8]$/);
		}
	});

	it('can promote a pawn', () => {
		const fen = '8/4P3/8/8/8/2k5/8/4K3 w - - 0 1';
		const p = { ...BOTS[3].params, temperature: 0, oversight: 0 };
		expect(chooseMove(fen, [{ uci: 'e7e8q', cp: 900 }], p)).toBe('e7e8q');
	});

	it('gives aggressive bots a taste for captures and checks', () => {
		const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2';
		expect(styleBonus(fen, 'e4d5', 'aggressive')).toBeGreaterThan(0);
		expect(styleBonus(fen, 'g1f3', 'aggressive')).toBe(0);
		expect(styleBonus(fen, 'g1f3', 'solid')).toBeGreaterThan(0);
	});

	it('scores mates above any material', () => {
		expect(scoreForMover({ mate: 2 }, true)).toBeGreaterThan(5000);
		expect(scoreForMover({ mate: 2 }, false)).toBeLessThan(-5000);
		expect(scoreForMover({ cp: 50 }, false)).toBe(-50);
	});

	it('blends settings for the rating slider', () => {
		const mid = paramsForRating(850);
		expect(mid.depth).toBeGreaterThanOrEqual(5);
		expect(mid.depth).toBeLessThanOrEqual(7);
		expect(paramsForRating(100).depth).toBe(BOTS[0].params.depth);
	});
});
