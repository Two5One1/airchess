import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSanAndPlay } from 'chessops/san';
import { parseUci } from 'chessops/util';

export type PvMove = { san: string; label: string; uci: string };

/**
 * Turns an engine line (UCI moves) into SAN with move numbers, e.g. "12. Nf3 Bb4 13. a3".
 * Stops at the first move that is not legal, which can happen with stale engine output.
 */
export function pvToSan(fen: string, pv: string[], max = 12): PvMove[] {
	const setup = parseFen(fen);
	if (setup.isErr) return [];
	const pos = Chess.fromSetup(setup.value);
	if (pos.isErr) return [];
	const p = pos.value;
	const out: PvMove[] = [];
	for (const uci of pv.slice(0, max)) {
		const parsed = parseUci(uci);
		if (!parsed) break;
		const move = normalizeMove(p, parsed);
		if (!p.isLegal(move)) break;
		const white = p.turn === 'white';
		const n = p.fullmoves;
		const san = makeSanAndPlay(p, move);
		const label = white ? `${n}. ${san}` : out.length === 0 ? `${n}… ${san}` : san;
		out.push({ san, label, uci });
	}
	return out;
}
