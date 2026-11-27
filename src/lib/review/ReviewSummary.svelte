<script lang="ts">
	import LabelBadge from './LabelBadge.svelte';
	import { LABELS, LABEL_ORDER } from './labels.js';
	import type { ReviewRecord } from './types.js';

	let { review, white, black }: { review: ReviewRecord; white: string; black: string } = $props();

	const pct = (n: number | null) => (n == null ? '…' : `${n.toFixed(1)}`);
</script>

<section class="summary" aria-label="Game summary">
	<table>
		<caption class="visually-hidden">Accuracy and move labels for each player</caption>
		<thead>
			<tr>
				<th scope="col"><span class="visually-hidden">Measure</span></th>
				<th scope="col" class="player" title={white}>White</th>
				<th scope="col" class="player" title={black}>Black</th>
			</tr>
		</thead>
		<tbody>
			<tr class="accuracy">
				<th scope="row">Accuracy</th>
				<td class="num">{pct(review.accuracy.white)}</td>
				<td class="num">{pct(review.accuracy.black)}</td>
			</tr>
			{#each LABEL_ORDER as l (l)}
				{@const w = review.counts.white[l] ?? 0}
				{@const b = review.counts.black[l] ?? 0}
				<tr class:faint={w + b === 0}>
					<th scope="row">
						<span class="label"><LabelBadge label={l} size={20} /> {LABELS[l].name}</span>
					</th>
					<td class="num">{w}</td>
					<td class="num">{b}</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if review.opening}
		<p class="opening"><span class="eco">{review.opening.eco}</span> {review.opening.name}</p>
	{/if}
</section>

<style>
	.summary {
		display: grid;
		gap: var(--space-2);
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}

	th,
	td {
		padding: 4px 0;
		text-align: left;
	}

	thead th {
		font-weight: 600;
		padding-bottom: var(--space-2);
	}

	.player {
		text-align: right;
		max-width: 8rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	td {
		text-align: right;
		width: 5.5rem;
	}

	tbody th {
		font-weight: 400;
	}

	.accuracy th,
	.accuracy td {
		font-size: var(--text-lg);
		font-weight: 600;
		padding-bottom: var(--space-2);
	}

	.label {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}

	.faint {
		color: var(--text-muted);
	}

	.faint :global(.badge) {
		opacity: 0.55;
	}

	.opening {
		font-weight: 500;
	}

	.eco {
		color: var(--text-muted);
		margin-right: 4px;
	}
</style>
