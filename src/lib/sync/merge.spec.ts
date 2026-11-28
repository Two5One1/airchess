import { describe, expect, it } from 'vitest';
import { decide, syncsKey } from './merge';

describe('decide', () => {
	it('adds records this device does not have', () => {
		expect(decide(undefined, undefined, undefined, 100, false)).toBe('apply');
	});

	it('takes the newer version from another device', () => {
		expect(decide({ updatedAt: 50 }, 'a', 'a', 100, false)).toBe('apply');
	});

	it('keeps a local edit that is newer and not yet synced', () => {
		expect(decide({ updatedAt: 200 }, 'b', 'a', 100, false)).toBe('keep');
	});

	it('takes the incoming version when nothing changed here, whatever the clocks say', () => {
		expect(decide({ updatedAt: 200 }, 'a', 'a', 100, false)).toBe('apply');
	});

	it('deletes when another device deleted, unless this device edited it later', () => {
		expect(decide({ updatedAt: 50 }, 'a', 'a', 100, true)).toBe('delete');
		expect(decide({ updatedAt: 200 }, 'b', 'a', 100, true)).toBe('keep');
		expect(decide(undefined, undefined, 'a', 100, true)).toBe('keep');
	});
});

describe('syncsKey', () => {
	it('keeps sign-in tokens and screen state on the device', () => {
		expect(syncsKey('lichess:token')).toBe(false);
		expect(syncsKey('analyse:session')).toBe(false);
		expect(syncsKey('puzzles:rating')).toBe(true);
		expect(syncsKey('accounts:linked')).toBe(true);
	});
});
