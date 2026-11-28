/**
 * Works out which sound a board change should make by comparing the piece placement before and
 * after. Only a change that is one move (forwards or backwards) makes a sound, so loading a new
 * puzzle, jumping through a game or starting the next lesson task stays quiet.
 */
export type MoveSound = 'move' | 'capture' | 'castle' | 'promote';

function squares(fen: string): string[] | null {
	const rows = fen.split(' ')[0]?.split('/');
	if (!rows || rows.length !== 8) return null;
	const out: string[] = [];
	for (const row of rows) {
		for (const ch of row) {
			if (ch >= '1' && ch <= '8') for (let i = 0; i < Number(ch); i++) out.push('.');
			else out.push(ch);
		}
	}
	return out.length === 64 ? out : null;
}

const isWhite = (p: string) => p !== '.' && p === p.toUpperCase();
const sameColour = (a: string, b: string) => a !== '.' && b !== '.' && isWhite(a) === isWhite(b);
const isPawn = (p: string) => p === 'P' || p === 'p';
/** Index 0 is a8, so rows 0 and 7 are the 8th and 1st ranks. */
const onLastRank = (i: number) => i < 8 || i >= 56;

/** The sound for a single forward move from a to b, or null if b is not one move after a. */
function forward(a: string[], b: string[]): MoveSound | null {
	const changed: number[] = [];
	for (let i = 0; i < 64; i++) if (a[i] !== b[i]) changed.push(i);
	if (changed.length < 2 || changed.length > 4) return null;
	const vacated = changed.filter((i) => b[i] === '.');
	const filled = changed.filter((i) => b[i] !== '.');

	if (changed.length === 4) {
		// Castling: a king and a rook of one colour both move.
		if (vacated.length !== 2 || filled.length !== 2) return null;
		const left = vacated.map((i) => a[i]).sort();
		const arrived = filled.map((i) => b[i]).sort();
		const kingAndRook =
			left.join('') === arrived.join('') &&
			(left.join('') === 'KR' || left.join('') === 'kr') &&
			sameColour(left[0], left[1]);
		return kingAndRook ? 'castle' : null;
	}

	if (filled.length !== 1) return null;
	const to = filled[0];
	const piece = b[to];
	const from = vacated.find(
		(i) =>
			a[i] === piece ||
			(isPawn(a[i]) && !isPawn(piece) && sameColour(a[i], piece) && onLastRank(to))
	);
	if (from === undefined) return null;
	if (a[to] !== '.' && sameColour(a[to], piece)) return null;
	// Three changes is only possible for en passant: the captured pawn's square empties too.
	if (changed.length === 3 && !(vacated.length === 2 && isPawn(piece) && a[to] === '.'))
		return null;
	if (a[from] !== piece) return 'promote';
	if (a[to] !== '.' || changed.length === 3) return 'capture';
	return 'move';
}

export function moveSoundFor(prevFen: string, nextFen: string): MoveSound | null {
	const a = squares(prevFen);
	const b = squares(nextFen);
	if (!a || !b) return null;
	const ahead = forward(a, b);
	if (ahead) return ahead;
	// Stepping back through a game: the reverse change is one move, so it gets a plain move sound.
	return forward(b, a) ? 'move' : null;
}
