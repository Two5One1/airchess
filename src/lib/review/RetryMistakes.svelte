<script lang="ts">
	import { chessgroundDests } from 'chessops/compat';
	import type { Key } from 'chessground/types';
	import type { DrawShape } from 'chessground/draw';
	import Board, { type Promotion } from '#lib/board/Board.svelte';
	import { positionFromFen, playLine } from '#lib/chess/material.js';
	import { makeFen } from 'chessops/fen';
	import { engine } from '#lib/engine/engine.svelte.js';
	import { moverWin } from './classify.js';
	import { toEngineUci } from './build.js';
	import LabelBadge from './LabelBadge.svelte';
	import { LABELS } from './labels.js';
	import type { ReviewRecord } from './types.js';
	import { sky } from '#lib/sky/moments.svelte.js';
	import { playSound } from '#lib/sound/sound.js';

	/**
	 * Replay the key mistakes of one side and try to find a better move (plan section 6.2).
	 * A move counts as found when it is the engine's move or loses no more than a Good move would.
	 */
	let {
		review,
		side,
		onExit
	}: { review: ReviewRecord; side: 'white' | 'black'; onExit: () => void } = $props();

	const RETRY_LABELS = ['blunder', 'mistake', 'miss', 'inaccuracy'];
	const items = $derived(
		review.moves.filter(
			(m) => RETRY_LABELS.includes(m.label) && (m.ply % 2 === 1) === (side === 'white')
		)
	);

	type Phase = 'trying' | 'checking' | 'found' | 'wrong' | 'shown';
	let index = $state(0);
	let phase = $state<Phase>('trying');
	let hint = $state(0);
	let found = $state(0);
	let triedFen = $state<string | null>(null);
	let message = $state('');

	const item = $derived(items[index]);
	const before = $derived(item ? review.evals[item.ply - 1] : null);
	const pos = $derived(before ? positionFromFen(triedFen ?? before.fen) : null);
	const best = $derived(before?.pv[0]);

	const shapes = $derived.by((): DrawShape[] => {
		if (!best) return [];
		if (phase === 'shown' || hint >= 2) {
			return [{ orig: best.slice(0, 2) as Key, dest: best.slice(2, 4) as Key, brush: 'green' }];
		}
		if (hint === 1) return [{ orig: best.slice(0, 2) as Key, brush: 'green' }];
		return [];
	});

	function reset() {
		phase = 'trying';
		hint = 0;
		triedFen = null;
		message = '';
	}

	async function onMove(orig: Key, dest: Key, promotion?: Promotion) {
		if (!before || !item || phase !== 'trying') return;
		const uci = orig + dest + (promotion ?? '');
		const start = positionFromFen(before.fen);
		const next = playLine(start, [uci])[0];
		if (!next) return;
		triedFen = makeFen(next.toSetup());
		const whiteMoved = start.turn === 'white';
		if (toEngineUci(before.fen, uci) === best || uci === best) {
			succeed('That is the engine’s move.');
			return;
		}
		phase = 'checking';
		const result = await engine.search(triedFen, { multipv: 1, depth: 12 });
		const score = result.lines[0]?.score;
		if (!score) {
			phase = 'wrong';
			message = 'That move could not be checked. Try again.';
			return;
		}
		const loss = moverWin(before.score, whiteMoved) - moverWin(score, whiteMoved);
		if (loss <= 5) succeed('Good move. That works too.');
		else {
			phase = 'wrong';
			message = 'Not quite. There is a stronger move here.';
			playSound('wrong');
		}
	}

	function succeed(text: string) {
		phase = 'found';
		message = text;
		playSound('solved');
		if (hint === 0) {
			found++;
			sky.play('great');
		}
	}

	function next() {
		if (index < items.length) index++;
		reset();
	}

	function tryAgain() {
		phase = 'trying';
		triedFen = null;
		message = '';
	}

	function restart() {
		index = 0;
		found = 0;
		reset();
	}

	function showMove() {
		phase = 'shown';
		triedFen = null;
	}
</script>

<div class="retry">
	{#if items.length === 0}
		<div class="panel done">
			<h2>No mistakes to retry</h2>
			<p>
				{side === 'white' ? 'White' : 'Black'} made no inaccuracies, mistakes or blunders in this game.
			</p>
			<button class="btn btn-primary" type="button" onclick={onExit}>Back to the review</button>
		</div>
	{:else if !item}
		<div class="panel done">
			<h2>All done</h2>
			<p>
				You found <span class="num">{found}</span> of <span class="num">{items.length}</span> without
				a hint.
			</p>
			<div class="row">
				<button class="btn btn-primary" type="button" onclick={restart}>Try them again</button>
				<button class="btn btn-quiet" type="button" onclick={onExit}>Back to the review</button>
			</div>
		</div>
	{:else if before && pos}
		<div class="board">
			<Board
				fen={triedFen ?? before.fen}
				orientation={side}
				turnColor={pos.turn}
				dests={phase === 'trying' ? chessgroundDests(pos) : new Map()}
				movableColor={phase === 'trying' ? side : undefined}
				{shapes}
				label="Retry position. Find a better move for {side === 'white' ? 'White' : 'Black'}."
				{onMove}
			/>
		</div>
		<div class="panel side" aria-live="polite">
			<p class="count">
				Position <span class="num">{index + 1}</span> of <span class="num">{items.length}</span>
			</p>
			<h2>Find a better move for {side === 'white' ? 'White' : 'Black'}</h2>
			<p class="was">
				In the game: <strong>{item.san}</strong>
				<span class="tag">
					<LabelBadge label={item.label} size={20} />
					{LABELS[item.label].name}
				</span>
			</p>

			{#if phase === 'checking'}
				<p>Checking your move…</p>
			{:else if phase === 'found'}
				<p class="ok">{message}</p>
				<button class="btn btn-primary" type="button" onclick={next}>Next position</button>
			{:else if phase === 'wrong'}
				<p class="no">{message}</p>
				<div class="row">
					<button class="btn btn-primary" type="button" onclick={tryAgain}>Try again</button>
					<button class="btn btn-quiet" type="button" onclick={showMove}>Show the move</button>
				</div>
			{:else if phase === 'shown'}
				<p>
					The engine’s move is shown with the arrow: <strong>
						{item.explanation.better ?? ''}
					</strong>.
				</p>
				<button class="btn btn-primary" type="button" onclick={next}>Next position</button>
			{:else}
				<p class="muted">Make a move on the board.</p>
				<div class="row">
					<button
						class="btn btn-quiet"
						type="button"
						onclick={() => (hint = Math.min(2, hint + 1))}
						disabled={hint >= 2}
					>
						{hint === 0 ? 'Hint: which piece?' : 'Hint: show the move'}
					</button>
					<button class="btn btn-quiet" type="button" onclick={next}>Skip</button>
				</div>
			{/if}
			<button class="btn btn-quiet exit" type="button" onclick={onExit}>Stop retrying</button>
		</div>
	{/if}
</div>

<style>
	.retry {
		display: grid;
		grid-template-columns:
			minmax(0, min(100%, calc(100dvh - var(--header-h) - 80px), 620px))
			minmax(300px, 380px);
		gap: var(--space-5);
		justify-content: center;
		align-items: start;
		padding: var(--space-4);
	}

	.board {
		box-shadow: var(--shadow-float);
		border-radius: var(--radius-board);
	}

	.side,
	.done {
		padding: var(--space-5);
		display: grid;
		gap: var(--space-3);
		align-content: start;
	}

	.done {
		grid-column: 1 / -1;
		max-width: 32rem;
		justify-self: center;
	}

	h2 {
		font-size: var(--text-lg);
	}

	.count,
	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.was {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.tag {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: var(--text-sm);
	}

	.ok,
	.no {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		font-weight: 500;
	}

	.ok {
		box-shadow: inset 3px 0 0 var(--label-best);
	}

	.no {
		box-shadow: inset 3px 0 0 var(--label-mistake);
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.exit {
		justify-self: start;
		margin-top: var(--space-2);
	}

	@media (max-width: 900px) {
		.retry {
			grid-template-columns: minmax(0, 1fr);
			padding: var(--space-2);
		}

		.board {
			max-width: 620px;
			width: 100%;
			justify-self: center;
		}
	}
</style>
