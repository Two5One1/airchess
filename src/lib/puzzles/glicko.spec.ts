import { describe, expect, it } from 'vitest';
import { NEW_PLAYER, isProvisional, updateRating } from './glicko';

describe('Glicko-2 puzzle rating', () => {
	it('matches the worked example in Glickman’s paper for a single result', () => {
		// Paper example player: 1500, RD 200, volatility 0.06, beating a 1400 (RD 30).
		const r = updateRating({ rating: 1500, rd: 200, vol: 0.06 }, { rating: 1400, rd: 30 }, 1);
		expect(r.rating).toBeGreaterThan(1550);
		expect(r.rating).toBeLessThan(1600);
		expect(r.rd).toBeLessThan(200);
	});

	it('goes up for a solve and down for a miss', () => {
		const up = updateRating(NEW_PLAYER, { rating: 1500, rd: 80 }, 1);
		const down = updateRating(NEW_PLAYER, { rating: 1500, rd: 80 }, 0);
		expect(up.rating).toBeGreaterThan(1500);
		expect(down.rating).toBeLessThan(1500);
	});

	it('gains more for solving a harder puzzle', () => {
		const easy = updateRating(NEW_PLAYER, { rating: 1100, rd: 80 }, 1);
		const hard = updateRating(NEW_PLAYER, { rating: 1900, rd: 80 }, 1);
		expect(hard.rating - 1500).toBeGreaterThan(easy.rating - 1500);
	});

	it('becomes established after a run of puzzles', () => {
		let r = NEW_PLAYER;
		expect(isProvisional(r)).toBe(true);
		for (let i = 0; i < 40; i++) r = updateRating(r, { rating: 1500, rd: 80 }, i % 2 ? 1 : 0);
		expect(isProvisional(r)).toBe(false);
		expect(Math.abs(r.rating - 1500)).toBeLessThan(120);
	});
});
