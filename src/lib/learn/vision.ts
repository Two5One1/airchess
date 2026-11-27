const FILES = 'abcdefgh';

export const ALL_SQUARES = Array.from(
	{ length: 64 },
	(_, i) => FILES[i % 8] + (Math.floor(i / 8) + 1)
);

export function randomSquare(random = Math.random, not?: string): string {
	let s: string;
	do s = ALL_SQUARES[Math.floor(random() * 64)];
	while (s === not);
	return s;
}

/** Four answer choices for "name the square", including the right one, in random order. */
export function nameChoices(answer: string, random = Math.random): string[] {
	const set = new Set([answer]);
	// Near misses teach more than random squares: same file or same rank first.
	const near = ALL_SQUARES.filter(
		(s) => s !== answer && (s[0] === answer[0] || s[1] === answer[1])
	);
	while (set.size < 3) set.add(near[Math.floor(random() * near.length)]);
	while (set.size < 4) set.add(randomSquare(random));
	return [...set].sort(() => random() - 0.5);
}

const KNIGHT = [
	[1, 2],
	[2, 1],
	[2, -1],
	[1, -2],
	[-1, -2],
	[-2, -1],
	[-2, 1],
	[-1, 2]
];

/** Fewest knight moves between two squares. */
export function knightDistance(from: string, to: string): number {
	const pos = (s: string) => [FILES.indexOf(s[0]), Number(s[1]) - 1];
	const [tx, ty] = pos(to);
	let frontier = [pos(from)];
	const seen = new Set([from]);
	for (let d = 0; d < 8; d++) {
		const next: number[][] = [];
		for (const [x, y] of frontier) {
			if (x === tx && y === ty) return d;
			for (const [dx, dy] of KNIGHT) {
				const nx = x + dx;
				const ny = y + dy;
				if (nx < 0 || nx > 7 || ny < 0 || ny > 7) continue;
				const k = FILES[nx] + (ny + 1);
				if (seen.has(k)) continue;
				seen.add(k);
				next.push([nx, ny]);
			}
		}
		frontier = next;
	}
	return Infinity;
}

/** Board placement (FEN first field) with a single white knight. */
export function knightPlacement(square: string): string {
	const file = FILES.indexOf(square[0]);
	const rank = Number(square[1]);
	const rows: string[] = [];
	for (let r = 8; r >= 1; r--) {
		if (r !== rank) rows.push('8');
		else rows.push((file ? String(file) : '') + 'N' + (7 - file ? String(7 - file) : ''));
	}
	return rows.join('/');
}
