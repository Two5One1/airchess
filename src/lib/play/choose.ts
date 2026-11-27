import { makeUci, parseUci } from 'chessops/util';
import { normalizeMove } from 'chessops/chess';
import { playLine, positionFromFen } from '#lib/chess/material.js';
import { toEngineUci } from '#lib/review/build.js';
import type { Score } from '#lib/engine/uci.js';
import type { BotParams, BotStyle } from './bots.js';

/** A candidate move with its score for the side to move, in centipawns. */
export type Candidate = { uci: string; cp: number };

/** Mate scores become very large centipawn values so they sort correctly. */
export function scoreForMover(score: Score, whiteToMove: boolean): number {
	const cp =
		score.mate !== undefined
			? Math.sign(score.mate) * (10000 - Math.abs(score.mate) * 10)
			: score.cp;
	return whiteToMove ? cp : -cp;
}

/** Style bonus in centipawns: how much a bot likes a move beyond its engine score. */
export function styleBonus(fen: string, uci: string, style: BotStyle): number {
	if (style === 'balanced') return 0;
	const pos = positionFromFen(fen);
	const parsed = parseUci(uci);
	if (!parsed || !('from' in parsed)) return 0;
	const move = normalizeMove(pos, parsed);
	if (!('from' in move)) return 0;
	const capture =
		pos.board.has(move.to) || (pos.board.getRole(move.from) === 'pawn' && move.to === pos.epSquare);
	const after = playLine(pos, [uci])[0];
	const check = after?.isCheck() ?? false;
	const sharp = capture || check;
	if (style === 'aggressive') return sharp ? 30 : 0;
	return sharp ? 0 : 20;
}

/**
 * Picks a move from the engine's candidates. Better moves are more likely; how much more likely
 * depends on the temperature. Now and then a weak bot overlooks things and plays any legal move.
 */
export function chooseMove(
	fen: string,
	candidates: Candidate[],
	params: BotParams,
	random: () => number = Math.random
): string | null {
	const pos = positionFromFen(fen);
	const legal: string[] = [];
	for (const [from, dests] of pos.allDests()) {
		const pawn = pos.board.getRole(from) === 'pawn';
		for (const to of dests) {
			const uci = toEngineUci(fen, makeUci({ from, to }));
			const promotes = pawn && (to >> 3 === 7 || to >> 3 === 0);
			if (promotes) for (const p of ['q', 'r', 'b', 'n']) legal.push(uci + p);
			else legal.push(uci);
		}
	}
	if (!legal.length) return null;

	if (params.oversight > 0 && random() < params.oversight) {
		// Oversights avoid moves that hang mate in one, so even Breeze is not absurd.
		const safe = legal.filter((u) => {
			const after = playLine(pos, [u])[0];
			if (!after) return false;
			for (const [f, ds] of after.allDests()) {
				for (const t of ds) {
					const reply = playLine(after, [makeUci({ from: f, to: t })])[0];
					if (reply?.isCheckmate()) return false;
				}
			}
			return true;
		});
		const pool = safe.length ? safe : legal;
		return pool[Math.floor(random() * pool.length)];
	}

	const usable = candidates.filter(
		(c) => legal.includes(c.uci) || legal.includes(toEngineUci(fen, c.uci))
	);
	if (!usable.length) return legal[Math.floor(random() * legal.length)];
	if (params.temperature <= 0 || usable.length === 1) return usable[0].uci;

	const values = usable.map((c) => c.cp + styleBonus(fen, c.uci, params.style));
	const best = Math.max(...values);
	const weights = values.map((v) => Math.exp((v - best) / params.temperature));
	const total = weights.reduce((a, b) => a + b, 0);
	let r = random() * total;
	for (let i = 0; i < usable.length; i++) {
		r -= weights[i];
		if (r <= 0) return usable[i].uci;
	}
	return usable[usable.length - 1].uci;
}
