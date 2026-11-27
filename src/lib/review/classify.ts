import type { Score } from '#lib/engine/uci.js';
import { isSacrifice, positionFromFen } from '#lib/chess/material.js';
import type { MoveLabel } from './labels.js';

/**
 * Move labels (plan section 7.3). A move's cost is how much win chance (0 to 100, mover's view)
 * it gives up compared with the engine's best move. Thresholds are starting values.
 */
export const THRESHOLDS = { excellent: 2, good: 5, inaccuracy: 10, mistake: 20 } as const;

/** Engine result for one position, from White's point of view. */
export type PositionEval = {
	fen: string;
	depth: number;
	/** Best line's score. */
	score: Score;
	/** Best line's moves (UCI). */
	pv: string[];
	/** Second-best line's score, when the search had two lines. */
	second?: Score;
};

/** Win chance with mate scores counted as a big but finite advantage, as Lichess does for accuracy. */
export function capWin(score: Score): number {
	const cp =
		score.mate !== undefined ? (score.mate > 0 ? 1000 : score.mate < 0 ? -1000 : 0) : score.cp;
	const c = Math.max(-1000, Math.min(1000, cp));
	return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1);
}

export function moverWin(score: Score, whiteMoved: boolean): number {
	const w = capWin(score);
	return whiteMoved ? w : 100 - w;
}

export type MoveInput = {
	/** Analysis of the position before the move. */
	before: PositionEval;
	/** Analysis of the position after the move. */
	after: PositionEval;
	/** The move played, in UCI as chessops writes it. */
	uci: string;
	/** Same move as the engine would write it (castling as e1g1), for comparing with its best move. */
	uciEngine?: string;
	/** The move is in the opening book (from the masters database). */
	book?: boolean;
	/** Cost of the opponent's previous move, and their win chance before it (mover's view). */
	opponentLoss?: number;
	moverWinBeforeOpponentError?: number;
	/** The previous move captured on the square this move goes to. */
	isRecapture?: boolean;
};

export type MoveVerdict = { label: MoveLabel; loss: number; winBefore: number; winAfter: number };

export function classifyMove(m: MoveInput): MoveVerdict {
	const pos = positionFromFen(m.before.fen);
	const whiteMoved = pos.turn === 'white';
	const winBest = moverWin(m.before.score, whiteMoved);
	const winAfter = moverWin(m.after.score, whiteMoved);
	const playedBest =
		m.before.pv[0] !== undefined && (m.before.pv[0] === m.uci || m.before.pv[0] === m.uciEngine);
	// Deeper searches sometimes disagree slightly; the engine's own move never counts as a loss.
	const loss = playedBest ? 0 : Math.max(0, winBest - winAfter);
	const v = (label: MoveLabel): MoveVerdict => ({ label, loss, winBefore: winBest, winAfter });

	let legal = 0;
	for (const [, dests] of pos.allDests()) legal += dests.size();
	if (legal === 1) return v('forced');
	if (m.book) return v('book');

	if (loss <= THRESHOLDS.excellent) {
		const sacrifice = isSacrifice(pos, m.uci, m.after.pv);
		if (sacrifice && winAfter >= 45 && winBest <= 97) return v('brilliant');
		if (m.before.second && !m.isRecapture) {
			const winSecond = moverWin(m.before.second, whiteMoved);
			if (winBest - winSecond >= 10 && winAfter >= 30 && winBest <= 97) return v('great');
		}
		return v(playedBest || loss === 0 ? 'best' : 'excellent');
	}
	if (loss <= THRESHOLDS.good) return v('good');

	// Missing the punishment: the opponent just erred and this move hands most of it back.
	if (
		loss > THRESHOLDS.inaccuracy &&
		(m.opponentLoss ?? 0) >= THRESHOLDS.inaccuracy &&
		m.moverWinBeforeOpponentError !== undefined &&
		winAfter >= m.moverWinBeforeOpponentError - 5
	) {
		return v('miss');
	}
	if (loss <= THRESHOLDS.inaccuracy) return v('inaccuracy');
	if (loss <= THRESHOLDS.mistake) return v('mistake');
	return v('blunder');
}
