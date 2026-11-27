import { makeSquare, parseUci } from 'chessops/util';
import { normalizeMove, type Position } from 'chessops/chess';
import { pvToSan } from '#lib/chess/pv.js';
import {
	attackersOf,
	balance,
	playLine,
	positionFromFen,
	ROLE_NAME,
	VALUE
} from '#lib/chess/material.js';
import type { Score } from '#lib/engine/uci.js';
import type { MoveVerdict, PositionEval } from './classify.js';

/**
 * Plain-English reasons for a move's label (plan section 7.6). Rule-based and worked out in the
 * browser from the engine's lines. Sides are named ("White can take it"), never "you".
 */
/** What kind of error a move was, for counting patterns across many games (Insights). */
export type MistakeKind =
	| 'allowed-mate'
	| 'missed-mate'
	| 'missed-chance'
	| 'hanging-piece'
	| 'double-attack'
	| 'lost-material'
	| 'other';

export type Explanation = {
	text: string;
	/** Set for inaccuracies, mistakes, misses and blunders. */
	kind?: MistakeKind;
	/** The better move, when there was one. */
	better?: string;
	/** The engine's line starting with the better move, as numbered SAN. */
	betterLine?: string[];
	/** The line that shows what goes wrong (or right) after the move played. */
	line?: string[];
};

const side = (c: 'white' | 'black') => (c === 'white' ? 'White' : 'Black');
const other = (c: 'white' | 'black') => (c === 'white' ? 'black' : 'white');

function mateFor(score: Score, color: 'white' | 'black'): number | null {
	if (score.mate === undefined || score.mate === 0) return null;
	const whiteMates = score.mate > 0;
	return whiteMates === (color === 'white') ? Math.abs(score.mate) : null;
}

export function materialPhrase(pawns: number): string {
	if (pawns >= 8) return 'the queen';
	if (pawns >= 5) return 'a rook';
	if (pawns >= 3) return 'a piece';
	if (pawns >= 2) return 'two pawns';
	return 'a pawn';
}

/** Material the side to move wins (positive) or loses (negative) over the first plies of a line. */
function materialSwing(
	start: Position,
	pv: string[],
	forColor: 'white' | 'black',
	plies = 4
): number {
	const line = playLine(start, pv.slice(0, plies));
	if (!line.length) return 0;
	// Judge after an even number of plies when possible, so recaptures count.
	const end = line.length >= 2 ? line[line.length - (line.length % 2 === 0 ? 1 : 2)] : line[0];
	return balance(end, forColor) - balance(start, forColor);
}

/** The piece a capture takes, if the move is a capture. */
function captured(pos: Position, uci: string) {
	const m = parseUci(uci);
	if (!m || !('from' in m)) return null;
	const move = normalizeMove(pos, m);
	const piece = pos.board.get(move.to);
	if (!piece) return null;
	return { role: piece.role, square: makeSquare(move.to), to: move.to };
}

/** Pieces of `victim` that the piece on `sq` attacks, most valuable first. */
function forkedTargets(pos: Position, sq: number, victim: 'white' | 'black') {
	const attacker = pos.board.get(sq);
	if (!attacker) return [];
	const targets: { role: string; square: string }[] = [];
	for (const t of pos.board[victim]) {
		const role = pos.board.getRole(t);
		if (!role || role === 'pawn') continue;
		if (attackersOf(pos, t, attacker.color).includes(sq)) {
			// Only targets worth more than the attacker, or undefended ones, are really threatened.
			const defended = attackersOf(pos, t, victim).length > 0;
			if (role === 'king' || VALUE[role] > VALUE[attacker.role] || !defended) {
				targets.push({ role, square: makeSquare(t) });
			}
		}
	}
	return targets.sort(
		(a, b) =>
			(b.role === 'king' ? 100 : VALUE[b.role as keyof typeof VALUE]) -
			(a.role === 'king' ? 100 : VALUE[a.role as keyof typeof VALUE])
	);
}

export function explain(
	verdict: MoveVerdict,
	before: PositionEval,
	after: PositionEval,
	playedSan: string,
	opening?: string
): Explanation {
	const pos = positionFromFen(before.fen);
	const mover = pos.turn;
	const opp = other(mover);
	const bestLine = pvToSan(before.fen, before.pv, 8);
	const better = bestLine[0]?.san;
	const replyLine = pvToSan(after.fen, after.pv, 8);
	const betterPart =
		better && better !== playedSan ? { better, betterLine: bestLine.map((m) => m.label) } : {};

	switch (verdict.label) {
		case 'forced':
			return { text: 'The only legal move.' };
		case 'book':
			return {
				text: opening ? `A well-known opening move: ${opening}.` : 'A well-known opening move.'
			};
		case 'brilliant': {
			const mate = mateFor(after.score, mover);
			return {
				text: mate
					? `A sacrifice that works: it leads to mate in ${mate}.`
					: 'A sacrifice that works: the material comes back or the attack is worth more.',
				line: replyLine.map((m) => m.label)
			};
		}
		case 'great':
			return {
				text:
					verdict.winAfter >= 60
						? `The only move that keeps the advantage. Anything else let ${side(opp)} back into the game.`
						: 'The only move that holds the position. The alternatives lose.'
			};
		case 'best':
			return { text: "The engine's top choice." };
		case 'excellent':
			return { text: `Almost as good as the engine's top choice.`, ...betterPart };
		case 'good':
			return {
				text: `A reasonable move, but ${better ?? 'another move'} was stronger.`,
				...betterPart
			};
	}

	// Inaccuracies, mistakes, misses and blunders: find the most concrete reason.
	const allowsMate = mateFor(after.score, opp);
	if (allowsMate) {
		return {
			text: `This allows ${side(opp)} to force mate in ${allowsMate}.`,
			kind: 'allowed-mate',
			line: replyLine.map((m) => m.label),
			...betterPart
		};
	}

	const hadMate = mateFor(before.score, mover);
	if (hadMate) {
		return { text: `This misses mate in ${hadMate}.`, kind: 'missed-mate', ...betterPart };
	}

	if (verdict.label === 'miss') {
		const gain = materialSwing(pos, before.pv, mover);
		return {
			text:
				gain >= 1
					? `${side(opp)}'s last move gave a chance: ${better} would have won ${materialPhrase(gain)}.`
					: `${side(opp)}'s last move gave a chance, and ${better} would have kept the advantage.`,
			kind: 'missed-chance',
			...betterPart
		};
	}

	const posAfter = positionFromFen(after.fen);
	const reply = after.pv[0];
	if (reply) {
		const take = captured(posAfter, reply);
		const replySan = replyLine[0]?.san;
		// What the opponent's best line wins is what this move lost.
		const lost = materialSwing(posAfter, after.pv, opp);
		if (take && take.role !== 'pawn' && lost >= VALUE[take.role] - 0.5) {
			const defended = attackersOf(posAfter, take.to, mover).length > 0;
			return {
				text: defended
					? `This allows ${replySan}, winning the ${ROLE_NAME[take.role]} on ${take.square}.`
					: `This leaves the ${ROLE_NAME[take.role]} on ${take.square} undefended. ${side(opp)} can take it with ${replySan}.`,
				kind: 'hanging-piece',
				...betterPart
			};
		}
		const afterReply = playLine(posAfter, [reply])[0];
		const m = parseUci(reply);
		if (afterReply && m && 'from' in m) {
			const to = normalizeMove(posAfter, m).to;
			const targets = forkedTargets(afterReply, to, mover);
			if (targets.length >= 2) {
				const [a, b] = targets;
				return {
					text: `This allows ${replySan}, attacking the ${a.role} and the ${b.role} at once.`,
					kind: 'double-attack',
					line: replyLine.map((x) => x.label),
					...betterPart
				};
			}
		}
		if (lost >= 1) {
			return {
				text: `This loses ${materialPhrase(lost)}.`,
				kind: 'lost-material',
				line: replyLine.map((x) => x.label),
				...betterPart
			};
		}
	}

	return {
		text: better ? `${better} was stronger.` : 'There was a stronger move.',
		kind: 'other',
		...betterPart
	};
}
