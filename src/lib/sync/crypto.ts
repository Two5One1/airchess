/**
 * The sync code and everything derived from it. The code is 25 random characters (125 bits).
 * From it each device works out, without asking anyone:
 *  - the vault id, which names the synced copy on the server;
 *  - the access token, which the server checks (it stores only a hash of it);
 *  - the encryption key, which never leaves the device, so the server only ever holds
 *    data it cannot read;
 *  - a key for record ids, so the server cannot see which game a record belongs to.
 */

/** Crockford's base 32: no I, L, O or U, so the code is easy to read aloud and type. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 25;
const enc = new TextEncoder();
const dec = new TextDecoder();

export function newCode(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
	return [...bytes].map((b) => ALPHABET[b & 31]).join('');
}

/** Turns what someone typed into the plain 25-character code, or null if it is not one. */
export function normaliseCode(input: string): string | null {
	const s = input.toUpperCase().replace(/[\s-]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
	if (s.length !== CODE_LENGTH) return null;
	return [...s].every((c) => ALPHABET.includes(c)) ? s : null;
}

/** ABCDE-FGHJK-MNPQR-STVWX-YZ012 */
export function formatCode(code: string): string {
	return code.match(/.{1,5}/g)?.join('-') ?? code;
}

export function toBase64(buf: ArrayBuffer | Uint8Array): string {
	const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
	let s = '';
	for (let i = 0; i < bytes.length; i += 0x8000) {
		s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	}
	return btoa(s);
}

export function fromBase64(s: string): Uint8Array<ArrayBuffer> {
	const bin = atob(s);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
}

const toBase64Url = (buf: ArrayBuffer) =>
	toBase64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export type SyncKeys = {
	/** 22 characters. */
	vault: string;
	/** 43 characters. */
	token: string;
	aes: CryptoKey;
	mac: CryptoKey;
};

export async function deriveKeys(code: string): Promise<SyncKeys> {
	const base = await crypto.subtle.importKey('raw', enc.encode(code), 'HKDF', false, [
		'deriveBits',
		'deriveKey'
	]);
	const params = (info: string): HkdfParams => ({
		name: 'HKDF',
		hash: 'SHA-256',
		salt: enc.encode('airchess-sync-v1'),
		info: enc.encode(info)
	});
	const [vault, token] = await Promise.all([
		crypto.subtle.deriveBits(params('vault'), base, 128),
		crypto.subtle.deriveBits(params('token'), base, 256)
	]);
	const aes = await crypto.subtle.deriveKey(
		params('encrypt'),
		base,
		{ name: 'AES-GCM', length: 256 },
		false,
		['encrypt', 'decrypt']
	);
	const mac = await crypto.subtle.deriveKey(
		params('record-id'),
		base,
		{ name: 'HMAC', hash: 'SHA-256', length: 256 },
		false,
		['sign']
	);
	return { vault: toBase64Url(vault), token: toBase64Url(token), aes, mac };
}

/** A record's id on the server: 22 characters that reveal nothing about the record. */
export async function recordId(mac: CryptoKey, table: string, key: string): Promise<string> {
	const sig = await crypto.subtle.sign('HMAC', mac, enc.encode(`${table}\u0000${key}`));
	return toBase64Url(sig.slice(0, 16));
}

async function pipe(bytes: Uint8Array<ArrayBuffer>, stream: TransformStream): Promise<ArrayBuffer> {
	return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();
}

/** Compresses and encrypts text. The result is base 64: a 12-byte nonce, then the ciphertext. */
export async function seal(aes: CryptoKey, text: string): Promise<string> {
	const zipped = await pipe(enc.encode(text), new CompressionStream('gzip'));
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, zipped);
	const out = new Uint8Array(12 + ct.byteLength);
	out.set(iv);
	out.set(new Uint8Array(ct), 12);
	return toBase64(out);
}

/** Reverses seal. Throws if the data was made with another key or has been changed. */
export async function unseal(aes: CryptoKey, data: string): Promise<string> {
	const bytes = fromBase64(data);
	const plain = await crypto.subtle.decrypt(
		{ name: 'AES-GCM', iv: bytes.subarray(0, 12) },
		aes,
		bytes.subarray(12)
	);
	return dec.decode(await pipe(new Uint8Array(plain), new DecompressionStream('gzip')));
}

/** A fast 53-bit hash (cyrb53), used to notice which records changed since the last sync. */
export function hashText(s: string): string {
	let h1 = 0xdeadbeef;
	let h2 = 0x41c6ce57;
	for (let i = 0; i < s.length; i++) {
		const c = s.charCodeAt(i);
		h1 = Math.imul(h1 ^ c, 2654435761);
		h2 = Math.imul(h2 ^ c, 1597334677);
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
