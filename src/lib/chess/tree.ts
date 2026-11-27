import { Chess, normalizeMove, type Position } from 'chessops/chess';
import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen';
import {
	ChildNode,
	defaultGame,
	isMate,
	makeComment,
	makePgn,
	parseComment,
	parsePgn,
	setStartingPosition,
	startingPosition,
	type Evaluation,
	type PgnNodeData
} from 'chessops/pgn';
import { makeSanAndPlay, parseSan } from 'chessops/san';
import { makeUci, parseUci } from 'chessops/util';

/**
 * A game as a tree: the main line plus any side lines, with comments.
 * Children[0] is always the main continuation. Plain data, no framework code, so it can be tested.
 */
export type TreeNode = {
	id: string;
	/** Half-moves played to reach this position. */
	ply: number;
	fen: string;
	/** The move that led here (absent on the root). */
	uci?: string;
	san?: string;
	comment?: string;
	nags?: number[];
	/** Clock time left after this move, in seconds, when the PGN had it. */
	clock?: number;
	/** Evaluation stored in the PGN (for example by Lichess), from White's point of view. */
	pgnEval?: { cp?: number; mate?: number };
	children: TreeNode[];
};

export class TreeError extends Error {}

function plyOf(fen: string): number {
	const parts = fen.split(' ');
	const full = Number(parts[5] ?? 1) || 1;
	return (full - 1) * 2 + (parts[1] === 'b' ? 1 : 0);
}

function evalFrom(e: Evaluation | undefined): TreeNode['pgnEval'] {
	if (!e) return undefined;
	return isMate(e) ? { mate: e.mate } : { cp: Math.round(e.pawns * 100) };
}

export class GameTree {
	readonly root: TreeNode;
	headers: Map<string, string>;
	#byId = new Map<string, TreeNode>();
	#parent = new Map<string, string>();
	#next = 0;

	private constructor(fen: string, headers?: Map<string, string>) {
		this.root = { id: this.#newId(), ply: plyOf(fen), fen, children: [] };
		this.#byId.set(this.root.id, this.root);
		this.headers = headers ?? new Map();
	}

	static fromFen(fen: string = INITIAL_FEN): GameTree {
		const setup = parseFen(fen.trim());
		if (setup.isErr) throw new TreeError('That FEN could not be read.');
		const pos = Chess.fromSetup(setup.value);
		if (pos.isErr) throw new TreeError(describeSetupError(pos.error.message));
		return new GameTree(makeFen(pos.value.toSetup()));
	}

	/** Reads the first game in a PGN. Moves after an illegal move are dropped and counted. */
	static fromPgn(text: string): { tree: GameTree; skipped: number; games: number } {
		const games = parsePgn(text);
		const game = games.find((g) => g.moves.children.length || g.headers.size) ?? games[0];
		if (!game) throw new TreeError('No game was found in that PGN.');
		const start = startingPosition(game.headers);
		if (start.isErr) throw new TreeError('The starting position in that PGN is not valid.');
		const headers = new Map(game.headers);
		const tree = new GameTree(makeFen(start.value.toSetup()), headers);
		let skipped = 0;

		const add = (
			pgnNode: { children: ChildNode<PgnNodeData>[] },
			parent: TreeNode,
			pos: Position
		) => {
			for (const child of pgnNode.children) {
				const p = pos.clone();
				const move = parseSan(p, child.data.san);
				if (!move) {
					skipped++;
					continue;
				}
				const san = makeSanAndPlay(p, move);
				const parsed = (child.data.comments ?? []).map(parseComment);
				const text = parsed
					.map((c) => c.text.trim())
					.filter(Boolean)
					.join(' ');
				const node = tree.#attach(parent, {
					uci: makeUci(move),
					san,
					fen: makeFen(p.toSetup()),
					comment: text || undefined,
					nags: child.data.nags?.length ? child.data.nags : undefined,
					clock: parsed.find((c) => c.clock !== undefined)?.clock,
					pgnEval: evalFrom(parsed.find((c) => c.evaluation)?.evaluation)
				});
				add(child, node, p);
			}
		};
		add(game.moves, tree.root, start.value);
		if (!tree.root.children.length && !game.headers.size) {
			throw new TreeError('No moves could be read from that PGN.');
		}
		return { tree, skipped, games: games.length };
	}

	node(id: string): TreeNode | undefined {
		return this.#byId.get(id);
	}

	parent(id: string): TreeNode | undefined {
		const p = this.#parent.get(id);
		return p ? this.#byId.get(p) : undefined;
	}

	/** Nodes from the root to this node, root included. */
	path(id: string): TreeNode[] {
		const out: TreeNode[] = [];
		let cur = this.#byId.get(id);
		while (cur) {
			out.unshift(cur);
			cur = this.parent(cur.id);
		}
		return out;
	}

	/** The main continuation from a node to the end, starting node included. */
	mainline(from: TreeNode = this.root): TreeNode[] {
		const out = [from];
		let cur = from;
		while (cur.children[0]) {
			cur = cur.children[0];
			out.push(cur);
		}
		return out;
	}

	isOnMainline(id: string): boolean {
		return this.path(id).every((n, i, arr) => i === 0 || arr[i - 1].children[0] === n);
	}

	position(id: string): Chess {
		const n = this.#byId.get(id);
		if (!n) throw new TreeError('Unknown move.');
		return Chess.fromSetup(parseFen(n.fen).unwrap()).unwrap();
	}

	/** Plays a move from a node. If that move already exists there, returns the existing node. */
	play(fromId: string, uci: string): TreeNode | null {
		const from = this.#byId.get(fromId);
		if (!from) return null;
		const pos = this.position(fromId);
		const parsed = parseUci(uci);
		if (!parsed) return null;
		// Castling arrives as king-to-g1 from the board and the engine; chessops stores king-to-rook.
		const move = normalizeMove(pos, parsed);
		if (!pos.isLegal(move)) return null;
		const norm = makeUci(move);
		const existing = from.children.find((c) => c.uci === norm);
		if (existing) return existing;
		const san = makeSanAndPlay(pos, move);
		return this.#attach(from, { uci: norm, san, fen: makeFen(pos.toSetup()) });
	}

	playSan(fromId: string, san: string): TreeNode | null {
		const pos = this.position(fromId);
		const move = parseSan(pos, san.trim());
		return move ? this.play(fromId, makeUci(move)) : null;
	}

	/** Deletes a move and everything after it. Returns the node to select next. */
	remove(id: string): TreeNode | undefined {
		const parent = this.parent(id);
		const node = this.#byId.get(id);
		if (!parent || !node) return undefined;
		parent.children = parent.children.filter((c) => c !== node);
		const drop = (n: TreeNode) => {
			this.#byId.delete(n.id);
			this.#parent.delete(n.id);
			n.children.forEach(drop);
		};
		drop(node);
		return parent;
	}

	/** Makes the line through this node the main line at every branch above it. */
	promote(id: string) {
		for (const n of this.path(id).slice(1)) {
			const parent = this.parent(n.id)!;
			parent.children = [n, ...parent.children.filter((c) => c !== n)];
		}
	}

	setComment(id: string, text: string) {
		const n = this.#byId.get(id);
		if (n) n.comment = text.trim() || undefined;
	}

	toPgn(): string {
		const game = defaultGame<PgnNodeData>(() => new Map());
		for (const [k, v] of this.headers) game.headers.set(k, v);
		if (this.root.fen !== INITIAL_FEN) {
			setStartingPosition(game.headers, this.position(this.root.id));
		}
		if (!game.headers.has('Result')) game.headers.set('Result', '*');
		const build = (from: TreeNode, into: { children: ChildNode<PgnNodeData>[] }) => {
			for (const c of from.children) {
				const comments: string[] = [];
				if (c.comment || c.clock !== undefined) {
					comments.push(makeComment({ text: c.comment ?? '', clock: c.clock }));
				}
				const child = new ChildNode<PgnNodeData>({ san: c.san!, comments, nags: c.nags });
				into.children.push(child);
				build(c, child);
			}
		};
		build(this.root, game.moves);
		return makePgn(game);
	}

	#attach(parent: TreeNode, data: Omit<TreeNode, 'id' | 'ply' | 'children'>): TreeNode {
		const node: TreeNode = { ...data, id: this.#newId(), ply: parent.ply + 1, children: [] };
		parent.children.push(node);
		this.#byId.set(node.id, node);
		this.#parent.set(node.id, parent.id);
		return node;
	}

	#newId() {
		return `n${this.#next++}`;
	}
}

/** Plain-English reasons a set-up position is not legal. */
export function describeSetupError(code: string): string {
	switch (code) {
		case 'ERR_EMPTY':
			return 'The board is empty.';
		case 'ERR_KINGS':
			return 'Each side needs exactly one king.';
		case 'ERR_PAWNS_ON_BACKRANK':
			return 'Pawns cannot stand on the first or last rank.';
		case 'ERR_OPPOSITE_CHECK':
			return 'The side not to move is in check, which cannot happen.';
		default:
			return 'This position is not legal.';
	}
}

/** Move number text for a node: "12." for White's move, "12…" for Black's. */
export function moveNumber(node: TreeNode): string {
	const n = Math.floor((node.ply - 1) / 2) + 1;
	return (node.ply - 1) % 2 === 0 ? `${n}.` : `${n}…`;
}

export function isWhiteMove(node: TreeNode): boolean {
	return (node.ply - 1) % 2 === 0;
}

const PIECE_WORD: Record<string, string> = {
	K: 'King',
	Q: 'Queen',
	R: 'Rook',
	B: 'Bishop',
	N: 'Knight'
};

/** Spoken form of a move for screen readers: "Knight to f3, check". */
export function sanToWords(san: string): string {
	if (san.startsWith('O-O-O'))
		return (
			'Castles queenside' + (san.includes('#') ? ', checkmate' : san.includes('+') ? ', check' : '')
		);
	if (san.startsWith('O-O'))
		return (
			'Castles kingside' + (san.includes('#') ? ', checkmate' : san.includes('+') ? ', check' : '')
		);
	const m = san.match(/^([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(=([QRBN]))?([+#])?/);
	if (!m) return san;
	const [, piece, fromFile, fromRank, capture, to, , promo, check] = m;
	let words = piece ? PIECE_WORD[piece] : 'Pawn';
	if (fromFile || fromRank) words += ` from ${fromFile ?? ''}${fromRank ?? ''}`;
	words += capture ? ` takes ${to}` : ` to ${to}`;
	if (promo) words += `, promotes to ${PIECE_WORD[promo]}`;
	if (check === '+') words += ', check';
	if (check === '#') words += ', checkmate';
	return words;
}
