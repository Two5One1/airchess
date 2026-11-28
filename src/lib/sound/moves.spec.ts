import { describe, expect, it } from 'vitest';
import { moveSoundFor } from './moves';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

describe('moveSoundFor', () => {
	it('plays a move sound for a quiet move, forwards and backwards', () => {
		expect(moveSoundFor(START, AFTER_E4)).toBe('move');
		expect(moveSoundFor(AFTER_E4, START)).toBe('move');
	});

	it('recognises a capture', () => {
		const before = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
		const after = 'rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2';
		expect(moveSoundFor(before, after)).toBe('capture');
		expect(moveSoundFor(after, before)).toBe('move');
	});

	it('recognises en passant as a capture', () => {
		const before = 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3';
		const after = 'rnbqkbnr/ppp1p1pp/5P2/3p4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3';
		expect(moveSoundFor(before, after)).toBe('capture');
	});

	it('recognises castling on both sides', () => {
		const before = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
		expect(moveSoundFor(before, 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1')).toBe('castle');
		expect(moveSoundFor(before, 'r3k2r/8/8/8/8/8/8/2KR3R b kq - 1 1')).toBe('castle');
	});

	it('recognises promotion, with and without a capture', () => {
		expect(moveSoundFor('8/4P3/8/8/8/8/8/k6K w - - 0 1', '4Q3/8/8/8/8/8/8/k6K b - - 0 1')).toBe(
			'promote'
		);
		expect(moveSoundFor('3r4/4P3/8/8/8/8/8/k6K w - - 0 1', '3N4/8/8/8/8/8/8/k6K b - - 0 1')).toBe(
			'promote'
		);
	});

	it('stays quiet when the board jumps to an unrelated position', () => {
		expect(moveSoundFor(START, '8/8/8/8/8/8/8/k6K w - - 0 1')).toBeNull();
		// One piece swapped for another, as when a lesson moves on to its next task.
		expect(moveSoundFor('8/8/8/8/8/8/8/R7 w - - 0 1', '8/8/8/8/8/8/8/2B5 w - - 0 1')).toBeNull();
		expect(moveSoundFor(START, START)).toBeNull();
	});

	it('stays quiet when a piece lands on one of its own side', () => {
		expect(moveSoundFor('8/8/8/8/8/8/8/RN6 w - - 0 1', '8/8/8/8/8/8/8/1R6 w - - 0 1')).toBeNull();
	});
});
