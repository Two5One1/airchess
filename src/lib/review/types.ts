import type { PositionEval } from './classify.js';
import type { Explanation } from './explain.js';
import type { MoveLabel } from './labels.js';

export type ReviewedMove = {
	ply: number;
	san: string;
	uci: string;
	label: MoveLabel;
	/** Win chance given up, 0 to 100, from the mover's point of view. */
	loss: number;
	winBefore: number;
	winAfter: number;
	explanation: Explanation;
};

export type LabelCounts = Partial<Record<MoveLabel, number>>;

export type ReviewRecord = {
	/** Same id as the game it reviews. */
	id: string;
	createdAt: number;
	updatedAt: number;
	engine: string;
	/** Depth every position has reached. */
	depth: number;
	/** The depth this review is aiming for. */
	targetDepth: number;
	complete: boolean;
	/** evals[ply] is the analysis of the position after that many half-moves (0 = start). */
	evals: (PositionEval | null)[];
	moves: ReviewedMove[];
	accuracy: { white: number | null; black: number | null };
	counts: { white: LabelCounts; black: LabelCounts };
	opening?: { eco: string; name: string };
	/** Half-moves that were in the opening book. */
	bookPlies: number;
	/** The biggest turning points, as ply numbers. */
	keyMoments: number[];
};
