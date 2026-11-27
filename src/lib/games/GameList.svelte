<script lang="ts">
	import type { GameSummary } from '#lib/games.js';
	import { resultText } from '#lib/games.js';

	let {
		games,
		actions
	}: {
		games: GameSummary[];
		actions?: import('svelte').Snippet<[GameSummary]>;
	} = $props();

	const SOURCE: Record<string, string> = {
		chesscom: 'Chess.com',
		lichess: 'Lichess',
		pgn: 'PGN',
		bot: 'vs computer',
		analysis: 'Analysis board'
	};

	const date = (t?: number) =>
		t
			? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
			: 'Date unknown';
	const pct = (n: number | null | undefined) => (n == null ? '–' : `${n.toFixed(1)}%`);
</script>

<ul class="list">
	{#each games as g (g.id)}
		<li>
			<a class="main" href="/review/{g.id}">
				<span class="players">
					{g.white}{g.whiteRating ? ` (${g.whiteRating})` : ''}
					<span class="vs">vs</span>
					{g.black}{g.blackRating ? ` (${g.blackRating})` : ''}
				</span>
				<span class="meta">
					{resultText(g)} · {SOURCE[g.source] ?? g.source}{g.timeClass ? ` · ${g.timeClass}` : ''} · {date(
						g.playedAt
					)}
				</span>
			</a>
			<span
				class="acc"
				aria-label={g.review
					? `Accuracy: White ${pct(g.review.accuracy.white)}, Black ${pct(g.review.accuracy.black)}`
					: 'Not reviewed yet'}
			>
				{#if g.review?.accuracy.white != null}
					<span class="pending">Accuracy</span>
					<span class="num" aria-hidden="true">
						{pct(g.review.accuracy.white)} · {pct(g.review.accuracy.black)}
					</span>
				{:else if g.review}
					<span class="pending">Review in progress</span>
				{:else}
					<span class="pending">Not reviewed</span>
				{/if}
			</span>
			{#if actions}<span class="actions">{@render actions(g)}</span>{/if}
		</li>
	{/each}
</ul>

<style>
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}

	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-3);
		border-top: 1px solid var(--divider);
	}

	li:first-child {
		border-top: 0;
	}

	.main {
		display: grid;
		min-width: 0;
		min-height: var(--tap);
		align-content: center;
		color: var(--text);
		text-decoration: none;
	}

	.main:hover .players {
		text-decoration: underline;
	}

	.players {
		font-weight: 500;
		overflow-wrap: anywhere;
	}

	.vs {
		color: var(--text-muted);
		font-weight: 400;
	}

	.meta,
	.pending {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.acc {
		display: grid;
		justify-items: end;
		font-size: var(--text-sm);
		font-weight: 500;
	}

	.actions {
		display: flex;
		gap: var(--space-1);
	}

	@media (max-width: 560px) {
		li {
			grid-template-columns: minmax(0, 1fr) auto;
		}

		.actions {
			grid-column: 1 / -1;
		}
	}
</style>
