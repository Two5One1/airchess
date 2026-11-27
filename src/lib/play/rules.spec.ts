import { describe, expect, it } from 'vitest';
import { GameTree } from '#lib/chess/tree.js';
import { gameEnd } from './rules';

function fensAfter(ucis: string[], fen?: string) {
	const tree = GameTree.fromFen(fen);
	let cur = tree.root;
	const out = [cur.fen];
	for (const u of ucis) {
		cur = tree.play(cur.id, u)!;
		out.push(cur.fen);
	}
	return out;
}

describe('gameEnd', () => {
	it('finds checkmate and who won', () => {
		const fens = fensAfter(['f2f3', 'e7e5', 'g2g4', 'd8h4']);
		expect(gameEnd(fens)).toEqual({ result: '0-1', reason: 'checkmate' });
	});

	it('finds threefold repetition', () => {
		const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
		expect(gameEnd(fensAfter(shuffle))).toBeNull();
		expect(gameEnd(fensAfter([...shuffle, ...shuffle]))).toEqual({
			result: '1/2-1/2',
			reason: 'threefold repetition'
		});
	});

	it('finds stalemate and bare kings', () => {
		expect(gameEnd(['k7/2Q5/1K6/8/8/8/8/8 b - - 0 1'])?.reason).toBe('stalemate');
		expect(gameEnd(['k7/8/1K6/8/8/8/8/8 w - - 0 1'])?.reason).toBe('insufficient material');
	});

	it('applies the fifty-move rule', () => {
		expect(gameEnd(['k7/8/1K6/8/8/8/8/7R w - - 100 80'])?.reason).toBe('the fifty-move rule');
	});
});
