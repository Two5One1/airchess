// Features for the estimated game rating. Plain JavaScript so the calibration script
// (scripts/calibrate-rating.mjs) and the site use exactly the same code.

export const FEATURES = [
	'intercept',
	'accuracy',
	'accuracy squared / 100',
	'average win-chance loss per move',
	'share of moves losing over 20',
	'share of moves losing 10 to 20',
	'share of moves losing 5 to 10',
	'log of moves played',
	'log of base time in seconds'
];

const moveAccuracy = (before, after) =>
	after >= before ? 100 : Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * (before - after)) - 3.1669 + 1));

/**
 * @param {number[]} whiteWin White's win chance (0-100) after each ply, starting position first.
 * @param {'white' | 'black'} side
 * @param {number} baseSeconds Starting clock time of the game, in seconds.
 * @returns {number[] | null} The feature vector, or null when the player made too few moves.
 */
export function features(whiteWin, side, baseSeconds) {
	const losses = [];
	const accs = [];
	for (let ply = 1; ply < whiteWin.length; ply++) {
		const whiteMoved = ply % 2 === 1;
		if (whiteMoved !== (side === 'white')) continue;
		const before = whiteMoved ? whiteWin[ply - 1] : 100 - whiteWin[ply - 1];
		const after = whiteMoved ? whiteWin[ply] : 100 - whiteWin[ply];
		losses.push(Math.max(0, before - after));
		accs.push(moveAccuracy(before, after));
	}
	if (losses.length < 15) return null;
	const n = losses.length;
	const harmonic = n / accs.reduce((s, a) => s + 1 / Math.max(a, 0.001), 0);
	const mean = accs.reduce((s, a) => s + a, 0) / n;
	const accuracy = (harmonic + mean) / 2;
	const share = (lo, hi) => losses.filter((l) => l > lo && l <= hi).length / n;
	return [
		1,
		accuracy,
		(accuracy * accuracy) / 100,
		losses.reduce((s, l) => s + l, 0) / n,
		share(20, 100),
		share(10, 20),
		share(5, 10),
		Math.log(n),
		Math.log(Math.max(15, baseSeconds) + 1)
	];
}
