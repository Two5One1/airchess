import { attacks } from 'chessops/attacks';
import { Chess, normalizeMove, type Position } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import type { Color, Role, Square } from 'chessops/types';

export const VALUE: Record<Role, number> = {
	pawn: 1,
	knight: 3,
	bishop: 3,
	rook: 5,
	queen: 9,
	king: 0
};

export const ROLE_NAME: Record<Role, string> = {
	pawn: 'pawn',
	knight: 'knight',
	bishop: 'bishop',
	rook: 'rook',
	queen: 'queen',
	king: 'king'
};

export function positionFromFen(fen: string): Position {
	return Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
}

/** Material for a side in pawns (pawn 1, knight and bishop 3, rook 5, queen 9). */
export function material(pos: Position, color: Color): number {
	let total = 0;
	for (const sq of pos.board[color]) {
		const role = pos.board.getRole(sq);
		if (role) total += VALUE[role];
	}
	return total;
}

/** Material balance from one side's point of view. */
export function balance(pos: Position, color: Color): number {
	return material(pos, color) - material(pos, color === 'white' ? 'black' : 'white');
}

/** Squares of `by`'s pieces that attack `target`. */
export function attackersOf(pos: Position, target: Square, by: Color): Square[] {
	const out: Square[] = [];
	const occupied = pos.board.occupied;
	for (const sq of pos.board[by]) {
		const piece = pos.board.get(sq);
		if (piece && attacks(piece, sq, occupied).has(target)) out.push(sq);
	}
	return out;
}

/**
 * Plays UCI moves on a copy of the position. Stops at the first move that is not legal.
 * Returns the positions after each move.
 */
export function playLine(pos: Position, ucis: string[]): Position[] {
	const out: Position[] = [];
	const p = pos.clone();
	for (const u of ucis) {
		const parsed = parseUci(u);
		if (!parsed) break;
		const move = normalizeMove(p, parsed);
		if (!p.isLegal(move)) break;
		p.play(move);
		out.push(p.clone());
	}
	return out;
}

/**
 * Is a move a sacrifice? True when the mover gives up at least two points of material
 * along the engine's best continuation (even after recapturing), or when the moved piece
 * is left where a cheaper piece can take it.
 */
export function isSacrifice(before: Position, uci: string, continuation: string[]): boolean {
	const mover = before.turn;
	const start = balance(before, mover);
	const afterMove = playLine(before, [uci]);
	if (!afterMove.length) return false;
	const posAfter = afterMove[0];

	// Along the line: the opponent replies, the mover answers, and so on. Judge after the mover's answers.
	const line = playLine(posAfter, continuation.slice(0, 4));
	const checkpoints = line.filter((_, i) => i % 2 === 1);
	if (checkpoints.length) {
		const worst = Math.min(...checkpoints.map((p) => balance(p, mover)));
		if (worst <= start - 2) return true;
	}

	// Declined sacrifices: the moved piece now stands en prise to a cheaper piece.
	const move = parseUci(uci);
	if (!move || !('from' in move)) return false;
	const to = normalizeMove(before, move).to;
	const role = posAfter.board.getRole(to);
	if (!role || VALUE[role] < 3) return false;
	const opponent = mover === 'white' ? 'black' : 'white';
	const attackers = attackersOf(posAfter, to, opponent);
	return attackers.some((sq) => {
		const r = posAfter.board.getRole(sq);
		return r !== undefined && r !== 'king' && VALUE[r] < VALUE[role];
	});
}
