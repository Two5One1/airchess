<script lang="ts">
	import { engine, type SearchUpdate } from '#lib/engine/engine.svelte.js';
	import { formatScore } from '#lib/engine/uci.js';
	import { pvToSan } from '#lib/chess/pv.js';
	import { playSound } from '#lib/sound/sound.js';

	let {
		fen,
		update,
		on = $bindable(true),
		lines = $bindable(3),
		gameOver = null,
		onPlay
	}: {
		fen: string;
		update: SearchUpdate | null;
		on?: boolean;
		lines?: number;
		/** Text to show instead of engine lines when the game has ended. */
		gameOver?: string | null;
		/** Plays the given moves (UCI) from the current position. */
		onPlay: (ucis: string[]) => void;
	} = $props();

	const fresh = $derived(update && update.fen === fen ? update : null);
	const LINE_CHOICES = [1, 2, 3, 5];
</script>

<section class="engine" aria-label="Engine">
	<div class="head">
		<label class="toggle">
			<input
				type="checkbox"
				role="switch"
				aria-label="Engine"
				bind:checked={on}
				onchange={() => playSound('switch')}
			/>
			<span class="title">Engine</span>
		</label>
		<span class="status" aria-live="polite">
			{#if !on}
				Off
			{:else if gameOver}
				Game over
			{:else if engine.status === 'loading'}
				Loading Stockfish…
			{:else if engine.status === 'error'}
				Could not start
			{:else if fresh}
				Depth <span class="num">{fresh.depth}</span>{fresh.done ? '' : '…'}
			{:else}
				Thinking…
			{/if}
		</span>
		<label class="lines-select">
			<span class="visually-hidden">Number of lines</span>
			<select bind:value={lines} disabled={!on}>
				{#each LINE_CHOICES as n (n)}
					<option value={n}>{n} {n === 1 ? 'line' : 'lines'}</option>
				{/each}
			</select>
		</label>
	</div>

	{#if on}
		{#if gameOver}
			<p class="note">{gameOver}</p>
		{:else if engine.status === 'error'}
			<div class="note">
				<p>{engine.error ?? 'The engine could not start in this browser.'}</p>
				<button class="btn btn-quiet" type="button" onclick={() => engine.start().catch(() => {})}>
					Try again
				</button>
			</div>
		{:else if !fresh || fresh.lines.length === 0}
			<ol class="lines" aria-busy="true">
				{#each Array(lines) as _, i (i)}
					<li class="placeholder">
						<span class="score">…</span><span class="pv">Calculating</span>
					</li>
				{/each}
			</ol>
		{:else}
			<ol class="lines">
				{#each fresh.lines as l (l.multipv)}
					{@const moves = pvToSan(fen, l.pv, 10)}
					<li>
						<span class="score num" class:black-better={(l.score.cp ?? l.score.mate ?? 0) < 0}>
							{formatScore(l.score)}
						</span>
						<span class="pv">
							{#each moves as m, i (i)}
								<button
									type="button"
									class="pv-move"
									title="Play up to {m.san}"
									onclick={() => onPlay(l.pv.slice(0, i + 1))}
								>
									{m.label}
								</button>{' '}
							{/each}
						</span>
					</li>
				{/each}
			</ol>
		{/if}
		<p class="credit">
			{engine.name}{engine.threads > 1 ? `, ${engine.threads} threads` : ''}, running on this device
		</p>
	{/if}
</section>

<style>
	.engine {
		display: grid;
		gap: var(--space-2);
	}

	.head {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.toggle {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap);
		cursor: pointer;
	}

	.toggle input {
		width: 20px;
		height: 20px;
		margin: 0;
		accent-color: var(--action);
	}

	.title {
		font-weight: 600;
	}

	.status {
		color: var(--text-muted);
		font-size: var(--text-sm);
		margin-right: auto;
	}

	.lines-select select {
		min-height: 36px;
		padding: 2px var(--space-2);
		font-size: var(--text-sm);
	}

	.lines {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 2px;
	}

	.lines li {
		display: grid;
		grid-template-columns: 3.4rem minmax(0, 1fr);
		gap: var(--space-2);
		align-items: start;
		padding: 4px 0;
		border-top: 1px solid var(--divider);
		font-size: var(--text-sm);
	}

	.score {
		display: inline-block;
		text-align: center;
		padding: 3px 4px;
		border-radius: 4px;
		font-weight: 600;
		background: var(--eval-day-bottom);
		color: #13243d;
	}

	.score.black-better {
		background: var(--eval-night-bottom);
		color: #e6edf7;
	}

	.pv {
		line-height: 1.7;
		overflow: hidden;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
	}

	.pv-move {
		border: 0;
		padding: 0 2px;
		background: none;
		color: var(--text);
		cursor: pointer;
		border-radius: 3px;
		font: inherit;
	}

	.pv-move:hover {
		background: var(--surface-hover);
	}

	.placeholder {
		color: var(--text-muted);
	}

	.note {
		display: grid;
		gap: var(--space-2);
		justify-items: start;
		color: var(--text-muted);
		font-size: var(--text-sm);
		padding: var(--space-2) 0;
	}

	.credit {
		color: var(--text-muted);
		font-size: var(--text-xs);
	}
</style>
