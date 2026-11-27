import { describe, expect, it } from 'vitest';
import { makeUci } from 'chessops/util';
import { positionFromFen } from '#lib/chess/material.js';
import { toEngineUci } from '#lib/review/build.js';
import { LESSONS, type FindTask, type SunsTask } from './lessons';
import { accepts, sunsDests, sunsDone, sunsMove } from './rules';

/** Breadth-first search: can the suns task be completed at all? */
function solvable(task: SunsTask, maxMoves = 10): boolean {
	type State = { placement: string; collected: string[] };
	let frontier: State[] = [{ placement: task.placement, collected: [] }];
	const seen = new Set<string>();
	for (let depth = 0; depth <= maxMoves; depth++) {
		const next: State[] = [];
		for (const s of frontier) {
			if (sunsDone(s.placement, new Set(s.collected), task.suns)) return true;
			for (const [from, tos] of sunsDests(s.placement)) {
				for (const to of tos) {
					const placement = sunsMove(s.placement, from, to);
					const collected =
						task.suns.includes(to) && !s.collected.includes(to)
							? [...s.collected, to].sort()
							: s.collected;
					const key = placement + '|' + collected.join(',');
					if (seen.has(key)) continue;
					seen.add(key);
					next.push({ placement, collected });
				}
			}
		}
		frontier = next;
	}
	return false;
}

function legalMoves(fen: string): string[] {
	const pos = positionFromFen(fen);
	const out: string[] = [];
	for (const [from, dests] of pos.allDests()) {
		for (const to of dests) {
			const u = toEngineUci(fen, makeUci({ from, to }));
			const promo = pos.board.getRole(from) === 'pawn' && (to >> 3 === 7 || to >> 3 === 0);
			if (promo) for (const p of 'qrbn') out.push(u + p);
			else out.push(u);
		}
	}
	return out;
}

describe('Flight School lessons', () => {
	for (const lesson of LESSONS) {
		describe(lesson.title, () => {
			lesson.tasks.forEach((task, i) => {
				it(`task ${i + 1} can be completed`, () => {
					if (task.kind === 'suns') {
						expect(solvable(task)).toBe(true);
						return;
					}
					const t = task as FindTask;
					const legal = legalMoves(t.fen);
					expect(legal.length).toBeGreaterThan(0);
					expect(legal).toContain(t.hint);
					expect(accepts(t.fen, t.hint, t.accept)).toBe(true);
					if ('moves' in t.accept) {
						for (const m of t.accept.moves) expect(legal).toContain(m);
					}
					for (const w of Object.keys(t.wrong ?? {})) {
						expect(legal).toContain(w);
						expect(accepts(t.fen, w, t.accept)).toBe(false);
					}
				});
			});
		});
	}

	it('accepts castling written either way', () => {
		const fen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
		expect(accepts(fen, 'e1g1', { castle: 'king' })).toBe(true);
		expect(accepts(fen, 'e1h1', { castle: 'king' })).toBe(true);
		expect(accepts(fen, 'e1f1', { castle: 'king' })).toBe(false);
	});
});
