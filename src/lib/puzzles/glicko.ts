/**
 * Glicko-2 rating for puzzles (Glickman's method, the system Lichess uses for puzzle ratings).
 * Each puzzle is treated as an opponent with the puzzle's rating.
 */
export type GlickoRating = { rating: number; rd: number; vol: number };

export const NEW_PLAYER: GlickoRating = { rating: 1500, rd: 350, vol: 0.06 };

const SCALE = 173.7178;
const TAU = 0.75;
const EPS = 1e-6;
const MIN_RD = 45;
const MAX_RD = 350;

export function updateRating(
	player: GlickoRating,
	opponent: { rating: number; rd: number },
	score: 0 | 1
): GlickoRating {
	const mu = (player.rating - 1500) / SCALE;
	const phi = player.rd / SCALE;
	const muJ = (opponent.rating - 1500) / SCALE;
	const phiJ = opponent.rd / SCALE;

	const g = 1 / Math.sqrt(1 + (3 * phiJ * phiJ) / (Math.PI * Math.PI));
	const e = 1 / (1 + Math.exp(-g * (mu - muJ)));
	const v = 1 / (g * g * e * (1 - e));
	const delta = v * g * (score - e);

	// New volatility by the Illinois method.
	const a = Math.log(player.vol * player.vol);
	const f = (x: number) => {
		const ex = Math.exp(x);
		return (
			(ex * (delta * delta - phi * phi - v - ex)) / (2 * (phi * phi + v + ex) ** 2) -
			(x - a) / (TAU * TAU)
		);
	};
	let A = a;
	let B: number;
	if (delta * delta > phi * phi + v) B = Math.log(delta * delta - phi * phi - v);
	else {
		let k = 1;
		while (f(a - k * TAU) < 0) k++;
		B = a - k * TAU;
	}
	let fA = f(A);
	let fB = f(B);
	for (let i = 0; i < 100 && Math.abs(B - A) > EPS; i++) {
		const C = A + ((A - B) * fA) / (fB - fA);
		const fC = f(C);
		if (fC * fB <= 0) {
			A = B;
			fA = fB;
		} else {
			fA /= 2;
		}
		B = C;
		fB = fC;
	}
	const vol = Math.exp(A / 2);

	const phiStar = Math.sqrt(phi * phi + vol * vol);
	const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
	const muNew = mu + phiNew * phiNew * g * (score - e);

	return {
		rating: muNew * SCALE + 1500,
		rd: Math.max(MIN_RD, Math.min(MAX_RD, phiNew * SCALE)),
		vol
	};
}

/** A rating is provisional until enough puzzles have narrowed it down. */
export function isProvisional(r: GlickoRating): boolean {
	return r.rd > 110;
}
