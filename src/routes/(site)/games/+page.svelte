<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import GameList from '#lib/games/GameList.svelte';
	import { deleteGame, listGames, restoreGame, type GameSummary } from '#lib/games.js';
	import { db } from '#lib/db.js';
	import { GameTree } from '#lib/chess/tree.js';
	import { autosync } from '#lib/accounts/autosync.svelte.js';
	import AccountStatus from '#lib/accounts/AccountStatus.svelte';
	import { sync } from '#lib/sync/sync.svelte.js';

	let games = $state<GameSummary[] | null>(null);
	let failed = $state(false);
	let query = $state('');
	let source = $state('all');
	let reviewed = $state('all');
	let undo = $state<{ label: string; saved: Awaited<ReturnType<typeof deleteGame>> } | null>(null);
	let undoTimer: ReturnType<typeof setTimeout> | undefined;

	async function refresh() {
		try {
			games = await listGames();
		} catch {
			failed = true;
		}
	}
	onMount(refresh);

	// New games fetched from linked accounts, finished background reviews and records from other
	// devices all show up without a reload.
	let seenChanges = 0;
	$effect(() => {
		const n = autosync.changes + sync.changes;
		if (n !== seenChanges) {
			seenChanges = n;
			refresh();
		}
	});

	const shown = $derived.by(() => {
		const q = query.trim().toLowerCase();
		return (games ?? []).filter((g) => {
			if (source !== 'all' && g.source !== source) return false;
			if (reviewed === 'yes' && !g.review) return false;
			if (reviewed === 'no' && g.review) return false;
			if (q && !`${g.white} ${g.black}`.toLowerCase().includes(q)) return false;
			return true;
		});
	});

	async function remove(g: GameSummary) {
		const saved = await deleteGame(g.id);
		clearTimeout(undoTimer);
		undo = { label: `${g.white} vs ${g.black}`, saved };
		undoTimer = setTimeout(() => (undo = null), 8000);
		await refresh();
	}

	async function undoDelete() {
		if (!undo) return;
		await restoreGame(undo.saved);
		undo = null;
		await refresh();
	}

	function exportPgn(g: GameSummary) {
		const blob = new Blob([g.pgn], { type: 'application/x-chess-pgn' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		const safe = `${g.white}-vs-${g.black}`.replace(/[^\w-]+/g, '_').slice(0, 60);
		a.download = `${safe}.pgn`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
	}

	async function analyse(g: GameSummary) {
		const pgn = GameTree.fromPgn(g.pgn).tree.toPgn();
		await db.kv.put({ key: 'analyse:session', value: { pgn, path: [] }, updatedAt: Date.now() });
		await goto('/analyse');
	}
</script>

<svelte:head>
	<title>My games · AirChess</title>
</svelte:head>

<div class="page">
	<div class="head">
		<h1>My games</h1>
		<a class="btn btn-primary" href="/review">Review a new game</a>
	</div>
	<p class="muted">Every game you import, play or review, saved on this device.</p>
	{#if autosync.anyLinked}
		<AccountStatus />
	{:else}
		<p class="link-hint">
			New games can appear here by themselves. Add your Chess.com or Lichess username in
			<a href="/settings#accounts">Settings</a>.
		</p>
	{/if}

	<section class="panel">
		<div class="filters" role="search">
			<label class="field">
				<span>Player name</span>
				<input type="search" bind:value={query} placeholder="Search by player" />
			</label>
			<label class="field">
				<span>From</span>
				<select bind:value={source}>
					<option value="all">Anywhere</option>
					<option value="chesscom">Chess.com</option>
					<option value="lichess">Lichess</option>
					<option value="pgn">PGN</option>
					<option value="bot">Games vs the computer</option>
				</select>
			</label>
			<label class="field">
				<span>Reviewed</span>
				<select bind:value={reviewed}>
					<option value="all">All games</option>
					<option value="yes">Reviewed</option>
					<option value="no">Not reviewed</option>
				</select>
			</label>
		</div>

		<div aria-live="polite">
			{#if undo}
				<p class="undo">
					Deleted {undo.label}.
					<button class="btn btn-quiet" type="button" onclick={undoDelete}>Undo</button>
				</p>
			{/if}
		</div>

		{#if failed}
			<p class="muted">Saved games could not be loaded from this browser's storage.</p>
		{:else if games === null}
			<p class="muted">Loading your games…</p>
		{:else if games.length === 0}
			<p class="muted">
				Games you import or play are saved here, on this device. <a href="/review">
					Review your first game
				</a>.
			</p>
		{:else if shown.length === 0}
			<p class="muted">No games match these filters.</p>
		{:else}
			<GameList games={shown}>
				{#snippet actions(g)}
					<button class="btn btn-quiet small" type="button" onclick={() => analyse(g)}>
						Analyse
					</button>
					<button class="btn btn-quiet small" type="button" onclick={() => exportPgn(g)}>
						PGN
					</button>
					<button
						class="btn btn-quiet small"
						type="button"
						onclick={() => remove(g)}
						aria-label="Delete {g.white} vs {g.black}"
					>
						Delete
					</button>
				{/snippet}
			</GameList>
		{/if}
	</section>
</div>

<style>
	.page {
		max-width: 980px;
		margin: 0 auto;
		padding: var(--space-6) var(--space-4) 0;
		display: grid;
		gap: var(--space-3);
	}

	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--space-3);
		flex-wrap: wrap;
	}

	h1 {
		font-size: var(--text-2xl);
	}

	.muted {
		color: var(--text-muted);
	}

	.link-hint {
		font-size: var(--text-sm);
	}

	section {
		padding: var(--space-4);
		display: grid;
		gap: var(--space-3);
	}

	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.field {
		display: grid;
		gap: var(--space-1);
		font-size: var(--text-sm);
		font-weight: 500;
		flex: 1 1 12rem;
	}

	.undo {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.small {
		min-height: 40px;
		padding: 0 var(--space-3);
		font-size: var(--text-sm);
	}
</style>
