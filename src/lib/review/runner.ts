import { engine } from '#lib/engine/engine.svelte.js';
import { explore } from '#lib/lichess/explorer.js';
import { db } from '#lib/db.js';
import type { GameTree, TreeNode } from '#lib/chess/tree.js';
import { buildReview, terminalEval } from './build.js';
import type { PositionEval } from './classify.js';
import type { ReviewRecord } from './types.js';

export const REVIEW_DEPTHS = { quick: 12, standard: 16, deep: 20 } as const;
export type ReviewDepth = keyof typeof REVIEW_DEPTHS;

const QUICK_PASS = 10;
const BOOK_MIN_GAMES = 20;
const BOOK_MAX_PLIES = 30;

export type Progress = { phase: 'book' | 'quick' | 'deep' | 'done'; done: number; total: number };

/** Which opening moves are book: played at least BOOK_MIN_GAMES times in the masters database. */
async function findBook(nodes: TreeNode[], signal: AbortSignal) {
	let bookPlies = 0;
	let opening: ReviewRecord['opening'];
	for (let ply = 1; ply < Math.min(nodes.length, BOOK_MAX_PLIES + 1); ply++) {
		if (signal.aborted) break;
		try {
			const res = await explore('masters', nodes[ply - 1].fen, null, signal);
			const hit = res.moves.find((m) => m.san === nodes[ply].san);
			if (!hit || hit.white + hit.draws + hit.black < BOOK_MIN_GAMES) break;
			bookPlies = ply;
			opening = hit.opening ?? opening;
		} catch {
			// The explorer is optional: without it, opening moves are judged by the engine alone.
			break;
		}
	}
	return { bookPlies, opening };
}

/**
 * Reviews the main line of a game. Results arrive through onUpdate as they improve:
 * first a quick pass over every position, then a deeper one. Progress is saved, so a review
 * that is interrupted carries on from where it stopped.
 */
export async function runReview(
	gameId: string,
	tree: GameTree,
	targetDepth: number,
	onUpdate: (r: ReviewRecord, p: Progress) => void,
	signal: AbortSignal
): Promise<ReviewRecord | null> {
	const nodes = tree.mainline();
	const existing = await db.reviews.get(gameId);
	const base = {
		id: gameId,
		createdAt: existing?.createdAt ?? Date.now(),
		engine: engine.name,
		targetDepth
	};
	const evals: (PositionEval | null)[] =
		existing && existing.evals.length === nodes.length
			? [...existing.evals]
			: nodes.map(() => null);

	let bookPlies = existing?.bookPlies ?? 0;
	let opening = existing?.opening;
	const emit = (p: Progress) => {
		const rec = buildReview(nodes, evals, bookPlies, opening, base);
		onUpdate(rec, p);
		return rec;
	};

	if (!existing) {
		onUpdate(buildReview(nodes, evals, 0, undefined, base), { phase: 'book', done: 0, total: 1 });
		({ bookPlies, opening } = await findBook(nodes, signal));
	}

	// Finished positions need no engine.
	nodes.forEach((n, i) => {
		evals[i] ??= terminalEval(n.fen);
	});

	await engine.start();
	engine.newGame();
	signal.addEventListener('abort', () => engine.stop(), { once: true });
	let lastSave = Date.now();

	for (const [phase, depth] of [
		['quick', Math.min(QUICK_PASS, targetDepth)],
		['deep', targetDepth]
	] as const) {
		const todo = nodes.map((_, i) => i).filter((i) => !evals[i] || evals[i]!.depth < depth);
		let done = 0;
		for (const i of todo) {
			if (signal.aborted) {
				const rec = emit({ phase, done, total: todo.length });
				await db.reviews.put(rec);
				return null;
			}
			const result = await engine.search(nodes[i].fen, { multipv: 2, depth });
			const [best, second] = result.lines;
			if (best) {
				evals[i] = {
					fen: nodes[i].fen,
					depth: best.depth,
					score: best.score,
					pv: best.pv,
					second: second?.score
				};
			}
			done++;
			emit({ phase, done, total: todo.length });
			if (Date.now() - lastSave > 4000) {
				lastSave = Date.now();
				await db.reviews.put(buildReview(nodes, evals, bookPlies, opening, base));
			}
		}
	}

	const final = emit({ phase: 'done', done: 1, total: 1 });
	await db.reviews.put(final);
	return final;
}
