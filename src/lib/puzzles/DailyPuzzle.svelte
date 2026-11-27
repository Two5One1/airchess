<script lang="ts">
	import { onMount } from 'svelte';
	import PuzzlePlayer from './PuzzlePlayer.svelte';
	import { dailyPuzzle, type Puzzle } from './data.js';
	import { sky } from '#lib/sky/moments.svelte.js';

	/** Today's puzzle, playable on the home page. Unrated; the same puzzle for everyone each day. */
	let puzzle = $state<Puzzle | null>(null);
	let failed = $state(false);
	let result = $state<boolean | null>(null);
	let player: { showSolution: () => void; retry: () => void } | undefined = $state();

	onMount(async () => {
		try {
			puzzle = await dailyPuzzle();
			if (!puzzle) failed = true;
		} catch {
			failed = true;
		}
	});

	function onDone(solved: boolean) {
		result = solved;
		if (solved) sky.play('great');
	}
</script>

<div class="daily">
	<div class="board">
		{#if puzzle}
			<PuzzlePlayer
				bind:this={player}
				{puzzle}
				{onDone}
				label="Today's puzzle. Find the best move."
			/>
		{:else}
			<div class="placeholder">
				<p>{failed ? "Today's puzzle could not be loaded." : 'Loading today’s puzzle…'}</p>
			</div>
		{/if}
	</div>
	<div class="text">
		<h2>Today's puzzle</h2>
		{#if puzzle}
			<p>
				Find the best move for <strong>
					{puzzle.fen.split(' ')[1] === 'w' ? 'Black' : 'White'}
				</strong>. Rated <span class="num">{puzzle.rating}</span>.
			</p>
			<div aria-live="polite">
				{#if result === true}
					<p class="msg good">Solved. A new one arrives tomorrow.</p>
				{:else if result === false}
					<p class="msg bad">Not quite.</p>
					<div class="row">
						<button
							class="btn btn-quiet"
							type="button"
							onclick={() => {
								result = null;
								player?.retry();
							}}
						>
							Try again
						</button>
						<button class="btn btn-quiet" type="button" onclick={() => player?.showSolution()}>
							Show solution
						</button>
					</div>
				{/if}
			</div>
		{/if}
		<p><a href="/puzzles">More puzzles at your level</a></p>
	</div>
</div>

<style>
	.daily {
		display: grid;
		grid-template-columns: minmax(0, 340px) minmax(0, 1fr);
		gap: var(--space-5);
		align-items: center;
	}

	.board {
		box-shadow: var(--shadow-float);
		border-radius: var(--radius-board);
	}

	.placeholder {
		aspect-ratio: 1;
		display: grid;
		place-items: center;
		border-radius: var(--radius-board);
		background: conic-gradient(
				var(--board-dark) 0 90deg,
				var(--board-light) 90deg 180deg,
				var(--board-dark) 180deg 270deg,
				var(--board-light) 270deg
			)
			0 0 / 25% 25%;
	}

	.placeholder p {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-1);
	}

	.text {
		display: grid;
		gap: var(--space-3);
		align-content: center;
	}

	h2 {
		font-size: var(--text-xl);
	}

	.msg {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		font-weight: 600;
	}

	.msg.good {
		box-shadow: inset 3px 0 0 var(--label-best);
	}

	.msg.bad {
		box-shadow: inset 3px 0 0 var(--label-mistake);
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-2);
	}

	@media (max-width: 700px) {
		.daily {
			grid-template-columns: minmax(0, 1fr);
		}

		.board {
			max-width: 420px;
		}
	}
</style>
