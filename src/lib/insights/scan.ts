import { GameTree } from '#lib/chess/tree.js';
import { positionFromFen, VALUE } from '#lib/chess/material.js';
import { engine } from '#lib/engine/engine.svelte.js';
import { buildReview, terminalEval } from '#lib/review/build.js';
import { capWin, type PositionEval } from '#lib/review/classify.js';
import type { MistakeKind } from '#lib/review/explain.js';
import type { MoveLabel } from '#lib/review/labels.js';
import type { PlayerGame } from './stats.js';

/** Engine results for one game, from the player's point of view (plan section 6.5, engine section). */
export type Phase = 'opening' | 'middlegame' | 'endgame';

export type GameScan = {
	id: string;
	accuracy: number | null;
	errors: { ply: number; label: MoveLabel; phase: Phase; kind: MistakeKind | null }[];
	/** The player reached a clearly winning position (about +3 or better) at some point. */
	hadWinning: boolean;
	/** False when Lichess's stored evaluations were used instead of the engine. */
	usedEngine: boolean;
};

export const SCAN_DEPTH = 10;

/** Opening for the first ten moves each; endgame once little material is left. */
export function phaseOf(fen: string, ply: number): Phase {
	if (ply <= 20) return 'opening';
	const pos = positionFromFen(fen);
	let pieces = 0;
	for (const sq of pos.board.occupied) {
		const role = pos.board.getRole(sq);
		if (role && role !== 'pawn' && role !== 'king') pieces += VALUE[role];
	}
	return pieces <= 20 ? 'endgame' : 'middlegame';
}

export async function scanGame(pg: PlayerGame, signal: AbortSignal): Promise<GameScan | null> {
	const tree = GameTree.fromPgn(pg.game.pgn).tree;
	const nodes = tree.mainline();
	const stored = nodes.slice(1).every((n) => n.pgnEval);
	const evals: (PositionEval | null)[] = [];

	for (let i = 0; i < nodes.length; i++) {
		if (signal.aborted) return null;
		const n = nodes[i];
		const end = terminalEval(n.fen);
		if (end) {
			evals.push(end);
			continue;
		}
		if (stored) {
			const e = i === 0 ? { cp: 15 } : n.pgnEval!;
			evals.push({
				fen: n.fen,
				depth: 0,
				score: e.mate !== undefined ? { mate: e.mate } : { cp: e.cp ?? 0 },
				pv: []
			});
			continue;
		}
		const r = await engine.search(n.fen, { multipv: 1, depth: SCAN_DEPTH });
		const best = r.lines[0];
		evals.push(best ? { fen: n.fen, depth: best.depth, score: best.score, pv: best.pv } : null);
	}

	const review = buildReview(nodes, evals, 0, undefined, {
		id: pg.game.sourceId,
		createdAt: Date.now(),
		engine: engine.name,
		targetDepth: SCAN_DEPTH
	});
	const mine = (ply: number) =>
		(ply % 2 === 1) === (positionFromFen(nodes[0].fen).turn === pg.colour);
	const errors = review.moves
		.filter(
			(m) => mine(m.ply) && (m.label === 'mistake' || m.label === 'blunder' || m.label === 'miss')
		)
		.map((m) => ({
			ply: m.ply,
			label: m.label,
			phase: phaseOf(nodes[m.ply - 1].fen, m.ply),
			kind: stored ? null : (m.explanation.kind ?? null)
		}));
	const hadWinning = evals.some((e, i) => {
		if (!e || i === 0 || !mine(i)) return false;
		const w = capWin(e.score);
		return (pg.colour === 'white' ? w : 100 - w) >= 85;
	});

	return {
		id: pg.game.sourceId,
		accuracy: review.accuracy[pg.colour],
		errors,
		hadWinning,
		usedEngine: !stored
	};
}
