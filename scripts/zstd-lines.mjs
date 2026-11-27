// Reads a .zst file line by line. The Lichess database files are written by pzstd, which puts a
// "skippable frame" before each compressed frame holding that frame's size. Node's zstd stream
// stops at the first skippable frame, so this reader walks the frames itself.
import { closeSync, openSync, readSync, fstatSync } from 'node:fs';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { createZstdDecompress, zstdDecompressSync } from 'node:zlib';

const ZSTD_MAGIC = 0xfd2fb528;
const isSkippable = (m) => (m & 0xfffffff0) === 0x184d2a50;

function readAt(fd, offset, length) {
	const buf = Buffer.alloc(length);
	const n = readSync(fd, buf, 0, length, offset);
	return n === length ? buf : buf.subarray(0, n);
}

export async function* zstdLines(path) {
	const fd = openSync(path, 'r');
	const size = fstatSync(fd).size;
	const first = readAt(fd, 0, 4).readUInt32LE(0);

	if (!isSkippable(first)) {
		closeSync(fd);
		const rl = createInterface({ input: createReadStream(path).pipe(createZstdDecompress()), crlfDelay: Infinity });
		for await (const line of rl) yield line;
		return;
	}

	let offset = 0;
	let carry = '';
	try {
		while (offset < size) {
			const magic = readAt(fd, offset, 4).readUInt32LE(0);
			if (!isSkippable(magic)) throw new Error(`Unexpected data at byte ${offset}`);
			const skipSize = readAt(fd, offset + 4, 4).readUInt32LE(0);
			// pzstd stores the next compressed frame's size in the skippable frame.
			const frameSize = readAt(fd, offset + 8, 4).readUInt32LE(0);
			offset += 8 + skipSize;
			const frame = readAt(fd, offset, frameSize);
			if (frame.readUInt32LE(0) !== ZSTD_MAGIC) throw new Error(`No zstd frame at byte ${offset}`);
			offset += frameSize;
			const text = carry + zstdDecompressSync(frame).toString('utf8');
			const parts = text.split('\n');
			carry = parts.pop() ?? '';
			for (const p of parts) yield p.endsWith('\r') ? p.slice(0, -1) : p;
		}
		if (carry) yield carry;
	} finally {
		closeSync(fd);
	}
}
