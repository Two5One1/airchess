import { describe, expect, it } from 'vitest';
import { pvToSan } from './pv';
import { decodeShareHash, encodeShareHash } from './share';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('pvToSan', () => {
	it('numbers moves from White', () => {
		expect(pvToSan(START, ['e2e4', 'e7e5', 'g1f3']).map((m) => m.label)).toEqual([
			'1. e4',
			'e5',
			'2. Nf3'
		]);
	});

	it('starts with an ellipsis when Black is to move', () => {
		const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
		expect(pvToSan(fen, ['c7c5', 'g1f3']).map((m) => m.label)).toEqual(['1… c5', '2. Nf3']);
	});

	it('stops at an illegal move', () => {
		expect(pvToSan(START, ['e2e4', 'e2e4'])).toHaveLength(1);
	});
});

describe('share links', () => {
	it('round-trips a PGN through the link', async () => {
		const pgn = '[White "A"]\n\n1. e4 e5 2. Nf3 { a comment } Nc6 *';
		const hash = await encodeShareHash(pgn);
		expect(hash.startsWith('pgn=')).toBe(true);
		expect(hash.slice('pgn='.length)).not.toMatch(/[+/=]/);
		expect(await decodeShareHash('#' + hash)).toBe(pgn);
	});

	it('ignores other hashes', async () => {
		expect(await decodeShareHash('#main')).toBeNull();
	});
});
