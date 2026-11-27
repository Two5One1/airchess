import { attacks } from 'chessops/attacks';
import { Board } from 'chessops/board';
import { parseBoardFen, makeBoardFen } from 'chessops/fen';
import { makeSquare, parseSquare } from 'chessops/util';
import { makeFen } from 'chessops/fen';
import { playLine, positionFromFen } from '#lib/chess/material.js';
import { toEngineUci } from '#lib/review/build.js';
import type { Accept } from './lessons.js';

/**
 * Movement for "collect the suns" tasks: white pieces move by their own rules on a board
 * with no kings and no turns. Black pieces never move and can be captured.
 */
export function sunsDests(placement: string): Map<string, string[]> {
	const board = parseBoardFen(placement).unwrap();
	const out = new Map<string, string[]>();
	for (const from of board.white) {
		const piece = board.get(from)!;
		const targets: number[] = [];
		if (piece.role === 'pawn') {
			const one = from + 8;
			if (one < 64 && !board.occupied.has(one)) {
				targets.push(one);
				const two = from + 16;
				if (from >> 3 === 1 && !board.occupied.has(two)) targets.push(two);
			}
			for (const d of [7, 9]) {
				const t = from + d;
				if (t < 64 && Math.abs((t & 7) - (from & 7)) === 1 && board.black.has(t)) targets.push(t);
			}
		} else {
			for (const t of attacks(piece, from, board.occupied)) {
				if (!board.white.has(t)) targets.push(t);
			}
		}
		if (targets.length) out.set(makeSquare(from), targets.map(makeSquare));
	}
	return out;
}

export function sunsMove(placement: string, from: string, to: string): string {
	const board = parseBoardFen(placement).unwrap();
	const f = parseSquare(from)!;
	const t = parseSquare(to)!;
	const piece = board.take(f)!;
	board.set(t, piece);
	return makeBoardFen(board);
}

/** Done when every sun has been visited and no black piece is left. */
export function sunsDone(placement: string, collected: Set<string>, suns: string[]): boolean {
	const board: Board = parseBoardFen(placement).unwrap();
	return suns.every((s) => collected.has(s)) && board.black.size() === 0;
}

/** Whether a move (UCI) completes a find task. */
export function accepts(fen: string, uci: string, accept: Accept): boolean {
	const pos = positionFromFen(fen);
	const after = playLine(pos, [uci])[0];
	if (!after) return false;
	if ('moves' in accept)
		return accept.moves.includes(toEngineUci(fen, uci)) || accept.moves.includes(uci);
	if ('check' in accept) return after.isCheck();
	if ('mate' in accept) return after.isCheckmate();
	if ('promote' in accept) return uci.length === 5 && uci[4] === accept.promote;
	if ('castle' in accept) {
		// Castling may arrive as king-to-g1 or king-to-rook; the engine form is always king-to-g1/c1.
		const from = parseSquare(uci.slice(0, 2))!;
		if (pos.board.getRole(from) !== 'king') return false;
		const toFile = toEngineUci(fen, uci).charCodeAt(2) - 97;
		const shift = toFile - (from & 7);
		return accept.castle === 'king' ? shift === 2 : shift === -2;
	}
	return false;
}

/** The FEN after a move, for showing a correct answer on the board. */
export function fenAfter(fen: string, uci: string): string | null {
	const after = playLine(positionFromFen(fen), [uci])[0];
	return after ? makeFen(after.toSetup()) : null;
}
