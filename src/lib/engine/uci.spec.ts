import { describe, expect, it } from 'vitest';
import { formatScore, parseInfo, toWhite, winChance } from './uci';

describe('parseInfo', () => {
	it('reads depth, multipv, score and the principal variation', () => {
		const info = parseInfo(
			'info depth 18 seldepth 24 multipv 2 score cp -34 nodes 120000 nps 900000 hashfull 10 tbhits 0 time 130 pv e7e5 g1f3 b8c6'
		);
		expect(info).toEqual({
			depth: 18,
			multipv: 2,
			score: { cp: -34 },
			bound: false,
			pv: ['e7e5', 'g1f3', 'b8c6'],
			nodes: 120000,
			nps: 900000
		});
	});

	it('reads mate scores and bounds', () => {
		const info = parseInfo('info depth 9 multipv 1 score mate -3 upperbound nodes 5 pv h7h8q');
		expect(info?.score).toEqual({ mate: -3 });
		expect(info?.bound).toBe(true);
	});

	it('ignores lines that are not search results', () => {
		expect(parseInfo('info string NNUE evaluation using nn-61e7af4bb97d.nnue')).toBeNull();
		expect(parseInfo('bestmove e2e4 ponder e7e5')).toBeNull();
		expect(parseInfo('info depth 1 currmove e2e4 currmovenumber 1')).toBeNull();
	});
});

describe('scores', () => {
	it('flips to White’s point of view when Black is to move', () => {
		expect(toWhite({ cp: 50 }, false)).toEqual({ cp: -50 });
		expect(toWhite({ mate: 2 }, false)).toEqual({ mate: -2 });
		expect(toWhite({ cp: 50 }, true)).toEqual({ cp: 50 });
	});

	it('turns evaluations into win chances', () => {
		expect(winChance({ cp: 0 })).toBe(50);
		expect(winChance({ cp: 100 })).toBeCloseTo(59.1, 1);
		expect(winChance({ cp: -100 })).toBeCloseTo(40.9, 1);
		expect(winChance({ mate: 3 })).toBe(100);
		expect(winChance({ mate: -1 })).toBe(0);
	});

	it('formats scores for display', () => {
		expect(formatScore({ cp: 84 })).toBe('+0.8');
		expect(formatScore({ cp: -120 })).toBe('−1.2');
		expect(formatScore({ cp: 2 })).toBe('0.0');
		expect(formatScore({ mate: 3 })).toBe('M3');
		expect(formatScore({ mate: -2 })).toBe('−M2');
	});
});
