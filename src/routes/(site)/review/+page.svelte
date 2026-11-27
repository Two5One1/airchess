<script lang="ts">
	import { onMount } from 'svelte';
	import ImportBox from '#lib/import/ImportBox.svelte';
	import GameList from '#lib/games/GameList.svelte';
	import { listGames, type GameSummary } from '#lib/games.js';

	let recent = $state<GameSummary[] | null>(null);
	let failed = $state(false);

	onMount(async () => {
		try {
			recent = (await listGames()).slice(0, 8);
		} catch {
			failed = true;
		}
	});
</script>

<svelte:head>
	<title>Review a game · AirChess</title>
	<meta
		name="description"
		content="Free chess game review: import from Chess.com or Lichess, or paste a PGN. Every move graded and explained."
	/>
</svelte:head>

<div class="page">
	<section class="panel intro">
		<h1>Review a game</h1>
		<p class="lede">
			Bring in a game and Stockfish, running on this device, grades every move and explains the
			mistakes.
		</p>
		<ImportBox idPrefix="review-import" />
	</section>

	<section class="panel" aria-labelledby="recent-title">
		<div class="head">
			<h2 id="recent-title">Your recent games</h2>
			{#if recent?.length}<a href="/games">All saved games</a>{/if}
		</div>
		{#if failed}
			<p class="muted">Saved games could not be loaded from this browser's storage.</p>
		{:else if recent === null}
			<p class="muted">Loading your games…</p>
		{:else if recent.length === 0}
			<p class="muted">
				Games you review are saved on this device. Your first one will appear here.
			</p>
		{:else}
			<GameList games={recent} />
		{/if}
	</section>
</div>

<style>
	.page {
		max-width: 860px;
		margin: 0 auto;
		padding: var(--space-6) var(--space-4) 0;
		display: grid;
		gap: var(--space-5);
	}

	section {
		padding: var(--space-5);
		display: grid;
		gap: var(--space-3);
	}

	h1 {
		font-size: var(--text-2xl);
	}

	h2 {
		font-size: var(--text-xl);
	}

	.lede,
	.muted {
		color: var(--text-muted);
	}

	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--space-3);
		flex-wrap: wrap;
	}

	@media (max-width: 760px) {
		.page {
			padding: var(--space-4) var(--space-3) 0;
		}

		section {
			padding: var(--space-4);
		}
	}
</style>
