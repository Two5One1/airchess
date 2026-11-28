<script lang="ts">
	import { autosync, SOURCE_NAMES } from './autosync.svelte.js';
	import { timeAgo } from '#lib/time.js';

	/** One or two lines on what the automatic game fetching is doing. Used in Settings and My games. */
	const names = $derived(
		(['chesscom', 'lichess'] as const)
			.filter((s) => autosync.linked[s])
			.map((s) => SOURCE_NAMES[s])
			.join(' and ')
	);
	const plural = (n: number) => (n === 1 ? 'game' : 'games');
</script>

<div class="status" aria-live="polite">
	{#if autosync.checking}
		<p>Checking {names} for new games…</p>
	{:else if autosync.lastCheck}
		<p>
			Checked {timeAgo(autosync.lastCheck.at)}: {autosync.lastCheck.added === 0
				? 'no new games'
				: `${autosync.lastCheck.added} new ${plural(autosync.lastCheck.added)}`}.
		</p>
		{#each autosync.lastCheck.errors as e (e)}
			<p class="error">{e}</p>
		{/each}
	{/if}
	{#if autosync.reviewing}
		<p>
			Reviewing new games in the background: <span class="num">{autosync.reviewing.done}</span> of
			<span class="num">{autosync.reviewing.total}</span> done.
		</p>
	{:else if autosync.queued && autosync.linked.autoReview}
		<p>
			<span class="num">{autosync.queued}</span> new {plural(autosync.queued)} waiting to be reviewed.
			Reviews run in the background while you are on a page that does not use the engine.
		</p>
	{/if}
</div>

<style>
	.status {
		display: grid;
		gap: var(--space-1);
		font-size: var(--text-sm);
	}

	.status:empty {
		display: none;
	}

	.error {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		box-shadow: inset 3px 0 0 var(--label-blunder);
	}
</style>
