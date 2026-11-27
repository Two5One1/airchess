import { describe, expect, it } from 'vitest';
import { knightDistance, knightPlacement, nameChoices } from './vision';
import { sunsDests } from './rules';

describe('Board Vision', () => {
	it('measures knight distances', () => {
		expect(knightDistance('b1', 'c3')).toBe(1);
		expect(knightDistance('a1', 'b2')).toBe(4);
		expect(knightDistance('a1', 'h8')).toBe(6);
		expect(knightDistance('e4', 'e4')).toBe(0);
	});

	it('places a single knight correctly', () => {
		expect(knightPlacement('a1')).toBe('8/8/8/8/8/8/8/N7');
		expect(knightPlacement('h8')).toBe('7N/8/8/8/8/8/8/8');
		expect(knightPlacement('e4')).toBe('8/8/8/8/4N3/8/8/8');
		expect(sunsDests(knightPlacement('e4')).get('e4')?.length).toBe(8);
	});

	it('offers four different choices including the answer', () => {
		for (let i = 0; i < 50; i++) {
			const c = nameChoices('d5');
			expect(new Set(c).size).toBe(4);
			expect(c).toContain('d5');
		}
	});
});
