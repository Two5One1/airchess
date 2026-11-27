/**
 * Share links carry the game inside the link itself (after the #), compressed.
 * The part after # is never sent to any server, so sharing uploads nothing.
 */
const PREFIX = 'pgn=';

function toBase64Url(bytes: Uint8Array): string {
	let s = '';
	for (const b of bytes) s += String.fromCharCode(b);
	return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
	const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
	const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
	return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
	const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
	return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function encodeShareHash(pgn: string): Promise<string> {
	const packed = await pipe(new TextEncoder().encode(pgn), new CompressionStream('deflate-raw'));
	return PREFIX + toBase64Url(packed);
}

/** Returns the PGN in a share hash, or null if the hash is not a share link. */
export async function decodeShareHash(hash: string): Promise<string | null> {
	const h = hash.replace(/^#/, '');
	if (!h.startsWith(PREFIX)) return null;
	const unpacked = await pipe(
		fromBase64Url(h.slice(PREFIX.length)),
		new DecompressionStream('deflate-raw')
	);
	return new TextDecoder().decode(unpacked);
}
