/**
 * Pure helpers for Stockfish's UCI text protocol and for turning evaluations into win chances.
 * Kept free of browser APIs so they can be unit tested.
 */

/** Engine score from the point of view of the side to move, as UCI reports it. */
export type Score = { cp: number; mate?: undefined } | { mate: number; cp?: undefined };

export type InfoLine = {
	depth: number;
	multipv: number;
	score: Score;
	/** Only a lower or upper bound, not an exact score. */
	bound: boolean;
	pv: string[];
	nodes?: number;
	nps?: number;
};

export function parseInfo(line: string): InfoLine | null {
	if (!line.startsWith('info ') || !line.includes(' pv ') || !line.includes(' score ')) return null;
	const t = line.split(/\s+/);
	let depth = 0;
	let multipv = 1;
	let score: Score | null = null;
	let bound = false;
	let nodes: number | undefined;
	let nps: number | undefined;
	let pv: string[] = [];
	for (let i = 1; i < t.length; i++) {
		switch (t[i]) {
			case 'depth':
				depth = Number(t[++i]);
				break;
			case 'multipv':
				multipv = Number(t[++i]);
				break;
			case 'nodes':
				nodes = Number(t[++i]);
				break;
			case 'nps':
				nps = Number(t[++i]);
				break;
			case 'score': {
				const kind = t[++i];
				const value = Number(t[++i]);
				score = kind === 'mate' ? { mate: value } : { cp: value };
				if (t[i + 1] === 'lowerbound' || t[i + 1] === 'upperbound') {
					bound = true;
					i++;
				}
				break;
			}
			case 'pv':
				pv = t.slice(i + 1);
				i = t.length;
				break;
		}
	}
	if (!score || !pv.length) return null;
	return { depth, multipv, score, bound, pv, nodes, nps };
}

/** Flip a side-to-move score to White's point of view. */
export function toWhite(score: Score, whiteToMove: boolean): Score {
	if (whiteToMove) return score;
	return score.mate !== undefined ? { mate: -score.mate } : { cp: -score.cp };
}

/**
 * White's chance of winning, 0 to 100, from a White-point-of-view score.
 * Uses the logistic curve Lichess publishes for its accuracy calculation.
 */
export function winChance(score: Score): number {
	if (score.mate !== undefined) {
		if (score.mate === 0) return 50;
		return score.mate > 0 ? 100 : 0;
	}
	const cp = Math.max(-1000, Math.min(1000, score.cp));
	return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Short text for an evaluation, from White's point of view: "+0.8", "−1.2", "M3", "−M2". */
export function formatScore(score: Score): string {
	if (score.mate !== undefined) {
		if (score.mate === 0) return '#';
		return (score.mate < 0 ? '−' : '') + 'M' + Math.abs(score.mate);
	}
	const pawns = score.cp / 100;
	if (Math.abs(pawns) < 0.05) return '0.0';
	return (pawns > 0 ? '+' : '−') + Math.abs(pawns).toFixed(1);
}

/** Spoken form for screen readers: "White is better by 0.8 pawns". */
export function describeScore(score: Score): string {
	if (score.mate !== undefined) {
		if (score.mate === 0) return 'Checkmate';
		const side = score.mate > 0 ? 'White' : 'Black';
		return `${side} can force mate in ${Math.abs(score.mate)}`;
	}
	const pawns = Math.abs(score.cp / 100);
	if (pawns < 0.15) return 'The position is equal';
	return `${score.cp > 0 ? 'White' : 'Black'} is better by ${pawns.toFixed(1)} pawns`;
}
