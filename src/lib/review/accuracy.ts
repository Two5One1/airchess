/**
 * Accuracy, using the method Lichess publishes (lichess.org/page/accuracy).
 * Win chances are 0 to 100 from the mover's point of view.
 */

/** Accuracy of one move, 0 to 100, from the mover's win chance before and after it. */
export function moveAccuracy(winBefore: number, winAfter: number): number {
	if (winAfter >= winBefore) return 100;
	const raw = 103.1668 * Math.exp(-0.04354 * (winBefore - winAfter)) - 3.1669 + 1;
	return Math.max(0, Math.min(100, raw));
}

function stdDev(xs: number[]): number {
	const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
	return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
}

function harmonicMean(xs: number[]): number {
	const valid = xs.map((x) => Math.max(x, 0.001));
	return valid.length / valid.reduce((a, b) => a + 1 / b, 0);
}

/**
 * Accuracy for each player over a game.
 * whiteWin[i] is White's win chance in the position after ply i (whiteWin[0] = starting position).
 * Returns null for a player with no moves.
 */
export function gameAccuracy(whiteWin: number[]): { white: number | null; black: number | null } {
	const n = whiteWin.length - 1;
	if (n < 1) return { white: null, black: null };

	// Volatility weights: moves in sharp positions count for more.
	const windowSize = Math.max(2, Math.min(8, Math.floor(n / 10)));
	const windows: number[][] = [];
	for (let i = 0; i < Math.min(windowSize, whiteWin.length) - 2; i++) {
		windows.push(whiteWin.slice(0, windowSize));
	}
	for (let i = 0; i + windowSize <= whiteWin.length; i++) {
		windows.push(whiteWin.slice(i, i + windowSize));
	}
	// As in Lichess: a window with no movement at all gets no weight.
	const weights = windows.map((w) => {
		const sd = stdDev(w);
		return sd === 0 ? 0 : Math.max(0.5, Math.min(12, sd));
	});

	const sides = {
		white: [] as { acc: number; w: number }[],
		black: [] as { acc: number; w: number }[]
	};
	for (let ply = 1; ply <= n; ply++) {
		const whiteMoved = ply % 2 === 1;
		const before = whiteMoved ? whiteWin[ply - 1] : 100 - whiteWin[ply - 1];
		const after = whiteMoved ? whiteWin[ply] : 100 - whiteWin[ply];
		const acc = moveAccuracy(before, after);
		(whiteMoved ? sides.white : sides.black).push({ acc, w: weights[ply - 1] ?? 1 });
	}

	const score = (moves: { acc: number; w: number }[]) => {
		if (!moves.length) return null;
		const harmonic = harmonicMean(moves.map((m) => m.acc));
		const totalWeight = moves.reduce((a, m) => a + m.w, 0);
		if (totalWeight === 0) return harmonic;
		const weighted = moves.reduce((a, m) => a + m.acc * m.w, 0) / totalWeight;
		return (weighted + harmonic) / 2;
	};
	return { white: score(sides.white), black: score(sides.black) };
}
