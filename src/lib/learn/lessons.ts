/**
 * Flight School (plan section 6.9). Two kinds of task:
 *  - 'suns': move your pieces to collect every sun on the board (and take any black pieces).
 *    Pieces move by their own rules on an otherwise empty board, and it is always your turn.
 *  - 'find': a real position; find a move that does what the task asks.
 * Every position and answer is checked by src/lib/learn/lessons.spec.ts.
 */
export type Accept =
	| { moves: string[] }
	| { check: true }
	| { mate: true }
	| { castle: 'king' | 'queen' }
	| { promote: 'q' };

export type SunsTask = {
	kind: 'suns';
	text: string;
	/** Piece placement only (the first field of a FEN). White pieces are yours. */
	placement: string;
	suns: string[];
};

export type FindTask = {
	kind: 'find';
	text: string;
	fen: string;
	accept: Accept;
	/** A move that solves it, for the hint. */
	hint: string;
	/** Specific feedback for tempting wrong moves. */
	wrong?: Record<string, string>;
	/** Shown after solving. */
	done?: string;
};

export type Task = SunsTask | FindTask;
export type Lesson = { id: string; title: string; intro: string; tasks: Task[] };

export const LESSONS: Lesson[] = [
	{
		id: 'pieces',
		title: 'How the pieces move',
		intro: 'Each piece moves in its own way. Move the piece to every sun on the board.',
		tasks: [
			{
				kind: 'suns',
				text: 'The rook moves in straight lines, along ranks and files, as far as it likes.',
				placement: '8/8/8/8/8/8/8/R7',
				suns: ['a5', 'e5', 'e8']
			},
			{
				kind: 'suns',
				text: 'The bishop moves diagonally, as far as it likes. It always stays on squares of one colour.',
				placement: '8/8/8/8/8/8/8/2B5',
				suns: ['e3', 'g5', 'd8']
			},
			{
				kind: 'suns',
				text: 'The queen combines the rook and the bishop: straight lines and diagonals.',
				placement: '8/8/8/8/8/8/8/3Q4',
				suns: ['d6', 'h2', 'a2']
			},
			{
				kind: 'suns',
				text: 'The knight jumps in an L shape: two squares one way, then one square to the side. It can jump over pieces.',
				placement: '8/8/8/8/8/8/8/1N6',
				suns: ['c3', 'e4', 'f6']
			},
			{
				kind: 'suns',
				text: 'The king moves one square in any direction.',
				placement: '8/8/8/8/8/8/8/4K3',
				suns: ['e2', 'f3', 'f4']
			},
			{
				kind: 'suns',
				text: 'Pawns move straight forward one square. On their first move they may go two.',
				placement: '8/8/8/8/8/8/4P3/8',
				suns: ['e4', 'e5']
			}
		]
	},
	{
		id: 'capture',
		title: 'Capturing and protecting',
		intro: 'You capture a piece by moving onto its square. A protected piece can be taken back.',
		tasks: [
			{
				kind: 'suns',
				text: 'Capture every black pawn with your rook.',
				placement: '8/8/p4p2/8/8/8/5p2/R7',
				suns: []
			},
			{
				kind: 'find',
				text: 'Pawns capture one square diagonally forward. Take the black pawn.',
				fen: '4k3/8/8/3pp3/4P3/8/8/4K3 w - - 0 1',
				accept: { moves: ['e4d5'] },
				hint: 'e4d5'
			},
			{
				kind: 'find',
				text: 'Your queen can take the knight or the bishop. Take the one that is not protected.',
				fen: '4k3/8/4p3/3n4/6b1/8/8/3QK3 w - - 0 1',
				accept: { moves: ['d1g4'] },
				hint: 'd1g4',
				wrong: {
					d1d5: 'The knight is protected by the pawn on e6, so you would lose your queen for it.'
				},
				done: 'The bishop had no protector, so you win it for free.'
			}
		]
	},
	{
		id: 'check',
		title: 'Check, checkmate and stalemate',
		intro:
			'Check means the king is attacked. Checkmate means it is attacked and cannot escape. Stalemate means the side to move has no legal move and is not in check: a draw.',
		tasks: [
			{
				kind: 'find',
				text: 'Put the black king in check.',
				fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
				accept: { check: true },
				hint: 'a1a8'
			},
			{
				kind: 'find',
				text: 'Checkmate in one. The black king is trapped behind its own pawns.',
				fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
				accept: { mate: true },
				hint: 'a1a8',
				done: 'This is called a back-rank mate.'
			},
			{
				kind: 'find',
				text: 'Checkmate in one, with your king helping the queen.',
				fen: '7k/Q7/6K1/8/8/8/8/8 w - - 0 1',
				accept: { mate: true },
				hint: 'a7g7'
			},
			{
				kind: 'find',
				text: 'Black has only a king. Checkmate it, and be careful not to stalemate.',
				fen: 'k7/8/1K6/2Q5/8/8/8/8 w - - 0 1',
				accept: { mate: true },
				hint: 'c5c8',
				wrong: {
					c5c7: 'That is stalemate: Black cannot move and is not in check, so the game is a draw.'
				}
			}
		]
	},
	{
		id: 'special',
		title: 'Castling, en passant and promotion',
		intro: 'Three special moves every player needs to know.',
		tasks: [
			{
				kind: 'find',
				text: 'Castling moves the king two squares towards a rook, and the rook jumps to the other side. Castle on the king side.',
				fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1',
				accept: { castle: 'king' },
				hint: 'e1g1'
			},
			{
				kind: 'find',
				text: 'Black’s pawn has just moved two squares, past your pawn. Capture it as if it had moved one: en passant.',
				fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1',
				accept: { moves: ['e5d6'] },
				hint: 'e5d6',
				done: 'En passant is only allowed straight after the two-square move.'
			},
			{
				kind: 'find',
				text: 'A pawn that reaches the last rank becomes another piece. Promote your pawn to a queen.',
				fen: '4k3/1P6/8/8/8/8/8/4K3 w - - 0 1',
				accept: { promote: 'q' },
				hint: 'b7b8q'
			}
		]
	},
	{
		id: 'mates',
		title: 'Basic checkmates',
		intro:
			'With a rook or a queen and your king, you can always force checkmate against a lone king.',
		tasks: [
			{
				kind: 'find',
				text: 'Checkmate with the rook. Your king guards the escape squares.',
				fen: '7k/8/6K1/8/8/8/8/R7 w - - 0 1',
				accept: { mate: true },
				hint: 'a1a8'
			},
			{
				kind: 'find',
				text: 'Two rooks: one guards a rank while the other gives check on the next. Finish the ladder.',
				fen: '4k3/R7/8/8/8/8/8/1R5K w - - 0 1',
				accept: { mate: true },
				hint: 'b1b8'
			},
			{
				kind: 'find',
				text: 'Checkmate with the queen and king.',
				fen: '4k3/8/4K3/8/8/8/8/Q7 w - - 0 1',
				accept: { mate: true },
				hint: 'a1a8'
			}
		]
	},
	{
		id: 'opening',
		title: 'Opening principles',
		intro: 'In the opening: take the centre, bring out your pieces, and get your king safe.',
		tasks: [
			{
				kind: 'find',
				text: 'Claim the centre: move a pawn two squares into the middle of the board.',
				fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
				accept: { moves: ['e2e4', 'd2d4'] },
				hint: 'e2e4'
			},
			{
				kind: 'find',
				text: 'Develop a knight towards the centre.',
				fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
				accept: { moves: ['g1f3', 'b1c3'] },
				hint: 'g1f3',
				wrong: {
					g1h3: 'A knight on the edge of the board controls fewer squares. Aim it at the centre.',
					b1a3: 'A knight on the edge of the board controls fewer squares. Aim it at the centre.'
				}
			},
			{
				kind: 'find',
				text: 'Your knight and bishop are out. Now get your king safe.',
				fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
				accept: { castle: 'king' },
				hint: 'e1g1'
			}
		]
	},
	{
		id: 'tactics',
		title: 'Tactics',
		intro: 'Tactics are short sequences that win material, often by attacking two things at once.',
		tasks: [
			{
				kind: 'find',
				text: 'Fork: attack the king and the queen with one move of your knight.',
				fen: 'q3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
				accept: { moves: ['b5c7'] },
				hint: 'b5c7',
				done: 'The king must move, and the knight takes the queen.'
			},
			{
				kind: 'find',
				text: 'Pin: put your bishop where the black knight cannot move without exposing its king.',
				fen: '4k3/3n4/8/8/8/8/8/4KB2 w - - 0 1',
				accept: { moves: ['f1b5'] },
				hint: 'f1b5'
			},
			{
				kind: 'find',
				text: 'Skewer: check the king so that when it steps aside, you win the queen behind it.',
				fen: 'R7/8/8/8/8/3k3q/8/K7 w - - 0 1',
				accept: { moves: ['a8a3'] },
				hint: 'a8a3',
				done: 'The king has to leave the rank, and the rook takes the queen.'
			}
		]
	},
	{
		id: 'endgames',
		title: 'Basic endgames',
		intro: 'With few pieces left, the kings become fighters and pawns race to promote.',
		tasks: [
			{
				kind: 'find',
				text: 'The rule of the square: draw a square from the black pawn to its promotion rank. Step your king inside it and you can catch the pawn.',
				fen: '7k/8/8/p7/8/5K2/8/8 w - - 0 1',
				accept: { moves: ['f3e2', 'f3e3', 'f3e4'] },
				hint: 'f3e4',
				wrong: {
					f3g2: 'That square is outside the pawn’s square, so the pawn runs through to promote.',
					f3g3: 'That square is outside the pawn’s square, so the pawn runs through to promote.',
					f3g4: 'That square is outside the pawn’s square, so the pawn runs through to promote.',
					f3f2: 'That square is outside the pawn’s square, so the pawn runs through to promote.',
					f3f4: 'That square is outside the pawn’s square, so the pawn runs through to promote.'
				}
			},
			{
				kind: 'find',
				text: 'The black king is outside your pawn’s square. Push the pawn: it promotes before the king can catch it.',
				fen: '8/8/5k2/P7/8/8/8/7K w - - 0 1',
				accept: { moves: ['a5a6'] },
				hint: 'a5a6'
			},
			{
				kind: 'find',
				text: 'The opposition: move your king directly in front of the black king, with one square between them.',
				fen: '8/8/8/3k4/8/2K5/8/8 w - - 0 1',
				accept: { moves: ['c3d3'] },
				hint: 'c3d3',
				done: 'With the opposition, the other king has to give way.'
			}
		]
	}
];
