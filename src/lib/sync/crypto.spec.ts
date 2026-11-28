import { describe, expect, it } from 'vitest';
import {
	deriveKeys,
	formatCode,
	hashText,
	newCode,
	normaliseCode,
	recordId,
	seal,
	unseal
} from './crypto';

describe('sync codes', () => {
	it('makes 25-character codes that survive formatting and sloppy typing', () => {
		const code = newCode();
		expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{25}$/);
		expect(normaliseCode(formatCode(code))).toBe(code);
		expect(normaliseCode(` ${formatCode(code).toLowerCase()} `)).toBe(code);
	});

	it('reads the letters people confuse with digits', () => {
		expect(normaliseCode('OIL00-00000-00000-00000-00000')).toBe('0110000000000000000000000');
	});

	it('rejects codes of the wrong length or with other characters', () => {
		expect(normaliseCode('ABCDE')).toBeNull();
		expect(normaliseCode('UUUUU-UUUUU-UUUUU-UUUUU-UUUUU')).toBeNull();
	});
});

describe('keys and encryption', () => {
	it('derives the same vault, token and record ids from the same code', async () => {
		const code = newCode();
		const [a, b] = await Promise.all([deriveKeys(code), deriveKeys(code)]);
		expect(a.vault).toBe(b.vault);
		expect(a.token).toBe(b.token);
		expect(a.vault).toMatch(/^[A-Za-z0-9_-]{22}$/);
		expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(await recordId(a.mac, 'games', 'x')).toBe(await recordId(b.mac, 'games', 'x'));
		expect(await recordId(a.mac, 'games', 'x')).not.toBe(await recordId(a.mac, 'kv', 'x'));
	});

	it('gives different codes different vaults', async () => {
		const [a, b] = await Promise.all([deriveKeys(newCode()), deriveKeys(newCode())]);
		expect(a.vault).not.toBe(b.vault);
	});

	it('round-trips data, and another code cannot read it', async () => {
		const mine = await deriveKeys(newCode());
		const other = await deriveKeys(newCode());
		const text = JSON.stringify({ t: 'games', k: 'abc', v: { pgn: '1. e4 e5 '.repeat(200) } });
		const sealed = await seal(mine.aes, text);
		expect(sealed.length).toBeLessThan(text.length);
		expect(await unseal(mine.aes, sealed)).toBe(text);
		await expect(unseal(other.aes, sealed)).rejects.toThrow();
	});
});

describe('hashText', () => {
	it('is stable and notices small changes', () => {
		expect(hashText('{"a":1}')).toBe(hashText('{"a":1}'));
		expect(hashText('{"a":1}')).not.toBe(hashText('{"a":2}'));
	});
});
