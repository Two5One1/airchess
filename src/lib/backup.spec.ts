import { describe, expect, it } from 'vitest';
import { BackupError, decide, parseBackup } from './backup';

describe('decide', () => {
	it('adds records that are not on the device', () => {
		expect(decide(undefined, { updatedAt: 5 })).toBe('add');
	});

	it('replaces a record only when the backup copy is newer', () => {
		expect(decide({ updatedAt: 5 }, { updatedAt: 9 })).toBe('update');
		expect(decide({ updatedAt: 9 }, { updatedAt: 5 })).toBe('keep');
		expect(decide({ updatedAt: 5 }, { updatedAt: 5 })).toBe('keep');
	});
});

describe('parseBackup', () => {
	it('accepts a current backup', () => {
		const b = parseBackup(JSON.stringify({ app: 'AirChess', format: 1, tables: { games: [] } }));
		expect(b.tables.games).toEqual([]);
	});

	it('rejects files that are not AirChess backups', () => {
		expect(() => parseBackup('not json')).toThrow(BackupError);
		expect(() => parseBackup(JSON.stringify({ app: 'Other', format: 1, tables: {} }))).toThrow(
			'not an AirChess backup'
		);
	});

	it('explains when a backup comes from a newer version', () => {
		expect(() => parseBackup(JSON.stringify({ app: 'AirChess', format: 99, tables: {} }))).toThrow(
			'newer version'
		);
	});
});
