import { describe, expect, it } from 'vitest';
import { GameTree, TreeError, moveNumber, sanToWords } from './tree';

const PGN = `[Event "Test"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 { King's pawn } e5 (1... c5 2. Nf3) 2. Nf3 { [%clk 0:04:58] } Nc6 3. Bb5 1-0`;

describe('GameTree', () => {
	it('reads a PGN with side lines, comments and clocks', () => {
		const { tree, skipped } = GameTree.fromPgn(PGN);
		expect(skipped).toBe(0);
		expect(tree.headers.get('White')).toBe('Alice');
		const main = tree.mainline().map((n) => n.san ?? '');
		expect(main).toEqual(['', 'e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
		const e4 = tree.root.children[0];
		expect(e4.comment).toBe("King's pawn");
		expect(e4.children.map((c) => c.san)).toEqual(['e5', 'c5']);
		expect(tree.mainline()[3].clock).toBe(298);
	});

	it('writes the game back to PGN with side lines and comments', () => {
		const { tree } = GameTree.fromPgn(PGN);
		const out = tree.toPgn();
		expect(out).toContain('[White "Alice"]');
		expect(out).toContain("{ King's pawn }");
		expect(out).toContain('( 1... c5 2. Nf3 )');
		expect(out).toContain('3. Bb5');
		const again = GameTree.fromPgn(out).tree;
		expect(again.mainline().length).toBe(6);
	});

	it('reuses an existing move instead of adding a duplicate', () => {
		const tree = GameTree.fromFen();
		const a = tree.play(tree.root.id, 'e2e4');
		const b = tree.play(tree.root.id, 'e2e4');
		expect(a).not.toBeNull();
		expect(a).toBe(b);
		expect(tree.root.children.length).toBe(1);
	});

	it('accepts castling written as king to g1 or king to rook', () => {
		const tree = GameTree.fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
		const a = tree.play(tree.root.id, 'e1g1');
		const b = tree.play(tree.root.id, 'e1h1');
		expect(a?.san).toBe('O-O');
		expect(b).toBe(a);
	});

	it('rejects illegal moves', () => {
		const tree = GameTree.fromFen();
		expect(tree.play(tree.root.id, 'e2e5')).toBeNull();
		expect(tree.playSan(tree.root.id, 'Ke2')).toBeNull();
	});

	it('promotes a side line to the main line', () => {
		const { tree } = GameTree.fromPgn(PGN);
		const c5 = tree.root.children[0].children[1];
		tree.promote(c5.id);
		expect(tree.mainline().map((n) => n.san ?? '')).toEqual(['', 'e4', 'c5', 'Nf3']);
	});

	it('deletes a move and everything after it', () => {
		const { tree } = GameTree.fromPgn(PGN);
		const nf3 = tree.mainline()[3];
		const back = tree.remove(nf3.id);
		expect(back?.san).toBe('e5');
		expect(tree.mainline().length).toBe(3);
		expect(tree.node(nf3.id)).toBeUndefined();
	});

	it('explains why a set-up position is illegal', () => {
		expect(() => GameTree.fromFen('8/8/8/8/8/8/8/8 w - - 0 1')).toThrow(TreeError);
		expect(() => GameTree.fromFen('k7/8/8/8/8/8/8/K6P w - - 0 1')).toThrow('first or last rank');
		expect(() => GameTree.fromFen('not a fen')).toThrow('could not be read');
	});

	it('starts move numbers from the FEN', () => {
		const tree = GameTree.fromFen(
			'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
		);
		const n = tree.play(tree.root.id, 'f1b5')!;
		expect(moveNumber(n)).toBe('3.');
		const m = tree.play(n.id, 'a7a6')!;
		expect(moveNumber(m)).toBe('3…');
	});
});

describe('sanToWords', () => {
	it('speaks moves in plain words', () => {
		expect(sanToWords('Nf3')).toBe('Knight to f3');
		expect(sanToWords('exd5')).toBe('Pawn from e takes d5');
		expect(sanToWords('Qxh7#')).toBe('Queen takes h7, checkmate');
		expect(sanToWords('e8=Q+')).toBe('Pawn to e8, promotes to Queen, check');
		expect(sanToWords('O-O-O')).toBe('Castles queenside');
		expect(sanToWords('Nbd2')).toBe('Knight from b to d2');
	});
});
