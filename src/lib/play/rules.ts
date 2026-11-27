import { positionFromFen } from '#lib/chess/material.js';

export type GameEnd = { result: '1-0' | '0-1' | '1/2-1/2'; reason: string };

/** The part of a FEN that decides repetition: pieces, side to move, castling and en passant. */
export function repetitionKey(fen: string): string {
	return fen.split(' ').slice(0, 4).join(' ');
}

/** Checks whether the game is over after the latest position (fens: every position so far, in order). */
export function gameEnd(fens: string[]): GameEnd | null {
	const fen = fens[fens.length - 1];
	const pos = positionFromFen(fen);
	if (pos.isCheckmate()) {
		return pos.turn === 'white'
			? { result: '0-1', reason: 'checkmate' }
			: { result: '1-0', reason: 'checkmate' };
	}
	if (pos.isStalemate()) return { result: '1/2-1/2', reason: 'stalemate' };
	if (pos.isInsufficientMaterial()) return { result: '1/2-1/2', reason: 'insufficient material' };
	if (pos.halfmoves >= 100) return { result: '1/2-1/2', reason: 'the fifty-move rule' };
	const key = repetitionKey(fen);
	if (fens.filter((f) => repetitionKey(f) === key).length >= 3) {
		return { result: '1/2-1/2', reason: 'threefold repetition' };
	}
	return null;
}
