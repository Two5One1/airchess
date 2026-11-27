import { normalizeMove } from 'chessops/chess';
import { makeSquare, parseUci, squareFile } from 'chessops/util';
import type { TreeNode } from '#lib/chess/tree.js';
import { positionFromFen } from '#lib/chess/material.js';
import { gameAccuracy } from './accuracy.js';
import { capWin, classifyMove, moverWin, type PositionEval } from './classify.js';
import { explain } from './explain.js';
import type { LabelCounts, ReviewRecord, ReviewedMove } from './types.js';

/** chessops writes castling as king-takes-rook (e1h1); engines write it as e1g1. */
export function toEngineUci(fenBefore: string, uci: string): string {
	const pos = positionFromFen(fenBefore);
	const parsed = parseUci(uci);
	if (!parsed || !('from' in parsed)) return uci;
	const move = normalizeMove(pos, parsed);
	if (!('from' in move)) return uci;
	const piece = pos.board.get(move.from);
	const target = pos.board.get(move.to);
	if (piece?.role === 'king' && target?.role === 'rook' && target.color === piece.color) {
		const kingside = squareFile(move.to) > squareFile(move.from);
		const rank = move.from >> 3;
		return makeSquare(move.from) + makeSquare(rank * 8 + (kingside ? 6 : 2));
	}
	return uci;
}

/** Analysis of a finished position, without asking the engine. */
export function terminalEval(fen: string): PositionEval | null {
	const pos = positionFromFen(fen);
	if (pos.isCheckmate()) {
		return { fen, depth: 99, score: { cp: pos.turn === 'white' ? -10000 : 10000 }, pv: [] };
	}
	if (pos.isStalemate() || pos.isInsufficientMaterial()) {
		return { fen, depth: 99, score: { cp: 0 }, pv: [] };
	}
	return null;
}

/**
 * Turns per-position engine results into move labels, explanations, accuracy and key moments.
 * Moves whose positions are not analysed yet are left out until they are.
 */
export function buildReview(
	nodes: TreeNode[],
	evals: (PositionEval | null)[],
	bookPlies: number,
	opening: ReviewRecord['opening'],
	base: Pick<ReviewRecord, 'id' | 'createdAt' | 'engine' | 'targetDepth'>
): ReviewRecord {
	const moves: ReviewedMove[] = [];
	const counts: { white: LabelCounts; black: LabelCounts } = { white: {}, black: {} };

	for (let ply = 1; ply < nodes.length; ply++) {
		const before = evals[ply - 1];
		const after = evals[ply];
		const node = nodes[ply];
		if (!before || !after || !node.uci || !node.san) continue;
		const prev = moves.find((m) => m.ply === ply - 1);
		const prevPrevEval = evals[ply - 2];
		const whiteMoved = positionFromFen(before.fen).turn === 'white';
		const verdict = classifyMove({
			before,
			after,
			uci: node.uci,
			uciEngine: toEngineUci(before.fen, node.uci),
			book: ply <= bookPlies,
			opponentLoss: prev?.loss,
			moverWinBeforeOpponentError: prevPrevEval
				? moverWin(prevPrevEval.score, whiteMoved)
				: undefined,
			isRecapture: prev
				? prev.uci.slice(2, 4) === node.uci.slice(2, 4) && prev.san.includes('x')
				: false
		});
		const explanation = explain(verdict, before, after, node.san, opening?.name);
		moves.push({ ply, san: node.san, uci: node.uci, ...verdict, explanation });
		const side = whiteMoved ? counts.white : counts.black;
		side[verdict.label] = (side[verdict.label] ?? 0) + 1;
	}

	// Accuracy needs every position; until then it waits.
	const allDone = evals.length === nodes.length && evals.every(Boolean);
	const accuracy = allDone
		? gameAccuracy(evals.map((e) => capWin(e!.score)))
		: { white: null, black: null };

	const turning = moves
		.filter((m) => ['blunder', 'mistake', 'miss', 'brilliant', 'great'].includes(m.label))
		.sort((a, b) => b.loss - a.loss || (a.label === 'brilliant' ? -1 : 1))
		.slice(0, 6)
		.map((m) => m.ply)
		.sort((a, b) => a - b);

	const depths = evals.filter(Boolean).map((e) => e!.depth);
	return {
		...base,
		updatedAt: Date.now(),
		depth: depths.length === nodes.length ? Math.min(...depths) : 0,
		complete: allDone && depths.every((d) => d >= base.targetDepth),
		evals,
		moves,
		accuracy,
		counts,
		opening,
		bookPlies,
		keyMoments: turning
	};
}
