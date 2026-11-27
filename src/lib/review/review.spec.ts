import { describe, expect, it } from 'vitest';
import { makeFen } from 'chessops/fen';
import { playLine, positionFromFen, isSacrifice } from '#lib/chess/material.js';
import { classifyMove, type PositionEval } from './classify';
import { explain } from './explain';
import { gameAccuracy, moveAccuracy } from './accuracy';

function after(fen: string, uci: string): string {
	return makeFen(playLine(positionFromFen(fen), [uci])[0].toSetup());
}

function ev(
	fen: string,
	score: PositionEval['score'],
	pv: string[],
	second?: PositionEval['score']
): PositionEval {
	return { fen, depth: 18, score, pv, second };
}

describe('classifyMove and explain', () => {
	it('calls a hanging queen a blunder and says why', () => {
		const before = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
		const fenAfter = after(before, 'd8h4');
		const v = classifyMove({
			before: ev(before, { cp: 40 }, ['b8c6', 'f1b5'], { cp: 50 }),
			after: ev(fenAfter, { cp: 900 }, ['f3h4', 'g8f6']),
			uci: 'd8h4'
		});
		expect(v.label).toBe('blunder');
		const e = explain(
			v,
			ev(before, { cp: 40 }, ['b8c6', 'f1b5']),
			ev(fenAfter, { cp: 900 }, ['f3h4', 'g8f6']),
			'Qh4'
		);
		expect(e.text).toBe('This leaves the queen on h4 undefended. White can take it with Nxh4.');
		expect(e.better).toBe('Nc6');
	});

	it('explains an allowed mate', () => {
		const before = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3';
		const fenAfter = after(before, 'g8f6');
		const v = classifyMove({
			before: ev(before, { cp: 30 }, ['g7g6']),
			after: ev(fenAfter, { mate: 1 }, ['h5f7']),
			uci: 'g8f6'
		});
		expect(v.label).toBe('blunder');
		const e = explain(
			v,
			ev(before, { cp: 30 }, ['g7g6']),
			ev(fenAfter, { mate: 1 }, ['h5f7']),
			'Nf6'
		);
		expect(e.text).toBe('This allows White to force mate in 1.');
		expect(e.line).toEqual(['4. Qxf7#']);
	});

	it('recognises a sound bishop sacrifice as brilliant', () => {
		const before = 'r1bq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 8';
		const line = ['g8h7', 'f3g5', 'h7g8', 'd1h5'];
		expect(isSacrifice(positionFromFen(before), 'd3h7', line)).toBe(true);
		const v = classifyMove({
			before: ev(before, { cp: 250 }, ['d3h7', ...line], { cp: 120 }),
			after: ev(after(before, 'd3h7'), { cp: 260 }, line),
			uci: 'd3h7'
		});
		expect(v.label).toBe('brilliant');
	});

	it('marks the engine move as best and an only move as forced', () => {
		const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
		const v = classifyMove({
			before: ev(start, { cp: 20 }, ['e2e4'], { cp: 18 }),
			after: ev(after(start, 'e2e4'), { cp: 20 }, ['e7e5']),
			uci: 'e2e4'
		});
		expect(v.label).toBe('best');

		// Black king in the corner, in check from the rook, with only b8 to go to.
		const forced = 'k7/8/2K5/8/8/8/8/R7 b - - 0 1';
		const legal = positionFromFen(forced);
		let n = 0;
		for (const [, d] of legal.allDests()) n += d.size();
		expect(n).toBe(1);
		const f = classifyMove({
			before: ev(forced, { mate: 3 }, ['a8b8']),
			after: ev(after(forced, 'a8b8'), { mate: 2 }, ['c6b6']),
			uci: 'a8b8'
		});
		expect(f.label).toBe('forced');
	});

	it('calls a move that finds the only good continuation great', () => {
		const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
		const v = classifyMove({
			before: ev(start, { cp: 150 }, ['g1f3'], { cp: -100 }),
			after: ev(after(start, 'g1f3'), { cp: 150 }, ['g8f6']),
			uci: 'g1f3'
		});
		expect(v.label).toBe('great');
	});
});

describe('accuracy', () => {
	it('gives 100 for a move that loses nothing', () => {
		expect(moveAccuracy(60, 60)).toBe(100);
		expect(moveAccuracy(60, 70)).toBe(100);
	});

	it('punishes bigger drops more', () => {
		expect(moveAccuracy(60, 55)).toBeGreaterThan(moveAccuracy(60, 40));
		expect(moveAccuracy(90, 10)).toBeLessThan(10);
	});

	it('scores a clean game higher than one with a blunder', () => {
		const clean = gameAccuracy([50, 52, 50, 53, 51, 54, 52, 55, 53]);
		// Ply 5 is White's move: White's win chance falls from 51 to 20.
		const blunder = gameAccuracy([50, 52, 50, 53, 51, 20, 22, 25, 22]);
		expect(clean.white!).toBeGreaterThan(90);
		expect(blunder.white!).toBeLessThan(clean.white!);
		expect(blunder.black!).toBeGreaterThanOrEqual(clean.black! - 5);
	});
});
