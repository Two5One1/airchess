<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import PuzzlePlayer from '#lib/puzzles/PuzzlePlayer.svelte';
	import { dailyPuzzle, pickPuzzle, puzzleById, type Puzzle } from '#lib/puzzles/data.js';
	import { FILTER_THEMES, themeName } from '#lib/puzzles/themes.js';
	import {
		NEW_PLAYER,
		isProvisional,
		updateRating,
		type GlickoRating
	} from '#lib/puzzles/glicko.js';
	import { db, type PuzzleAttempt } from '#lib/db.js';
	import { GameTree } from '#lib/chess/tree.js';
	import { sky } from '#lib/sky/moments.svelte.js';

	const RATING_KEY = 'puzzles:rating';

	let rating = $state<GlickoRating>(NEW_PLAYER);
	let theme = $state('');
	let puzzle = $state<Puzzle | null>(null);
	let rated = $state(true);
	let result = $state<{ solved: boolean; change: number } | null>(null);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let empty = $state(false);
	let history = $state<PuzzleAttempt[]>([]);
	let played = new Set<string>();
	let player: { showSolution: () => void; retry: () => void } | undefined = $state();

	const shownRating = $derived(Math.round(rating.rating));

	async function next() {
		result = null;
		empty = false;
		error = null;
		loading = true;
		try {
			const p = await pickPuzzle(rating.rating, { theme: theme || undefined, exclude: played });
			if (!p) empty = true;
			puzzle = p;
			rated = true;
		} catch {
			error = 'Puzzles could not be loaded. Check your connection and try again.';
		} finally {
			loading = false;
		}
	}

	onMount(async () => {
		const saved = (await db.kv.get(RATING_KEY))?.value as GlickoRating | undefined;
		if (saved) rating = saved;
		history = await db.puzzles.orderBy('updatedAt').reverse().limit(12).toArray();
		played = new Set((await db.puzzles.toCollection().primaryKeys()) as string[]);
		const q = page.url.searchParams;
		try {
			if (q.get('daily')) {
				puzzle = await dailyPuzzle();
				rated = false;
				loading = false;
				return;
			}
			if (q.get('id') && q.get('r')) {
				puzzle = await puzzleById(q.get('id')!, Number(q.get('r')));
				rated = false;
				loading = false;
				if (puzzle) return;
			}
		} catch {
			// Fall through to a normal rated puzzle.
		}
		await next();
	});

	async function onDone(solved: boolean) {
		if (!puzzle) return;
		if (!rated) {
			result = { solved, change: 0 };
			if (solved) sky.play('great');
			return;
		}
		if (result) return;
		const before = rating;
		const after = updateRating(before, { rating: puzzle.rating, rd: 80 }, solved ? 1 : 0);
		rating = after;
		result = { solved, change: Math.round(after.rating) - Math.round(before.rating) };
		if (solved) sky.play('great');
		const attempt: PuzzleAttempt = {
			id: puzzle.id,
			solved,
			puzzleRating: puzzle.rating,
			ratingBefore: before.rating,
			ratingAfter: after.rating,
			themes: puzzle.themes,
			updatedAt: Date.now()
		};
		played.add(puzzle.id);
		history = [attempt, ...history].slice(0, 12);
		await db.transaction('rw', db.kv, db.puzzles, async () => {
			await db.kv.put({ key: RATING_KEY, value: after, updatedAt: Date.now() });
			await db.puzzles.put(attempt);
		});
	}

	async function analyse() {
		if (!puzzle) return;
		const tree = GameTree.fromFen(puzzle.fen);
		let cur = tree.root;
		for (const m of puzzle.moves) {
			const n = tree.play(cur.id, m);
			if (!n) break;
			cur = n;
		}
		const path = tree
			.path(cur.id)
			.slice(1, 2)
			.map((n) => n.uci!);
		await db.kv.put({
			key: 'analyse:session',
			value: { pgn: tree.toPgn(), path },
			updatedAt: Date.now()
		});
		await goto('/analyse');
	}

	function changeTheme() {
		next();
	}

	const sign = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '±0');
</script>

<svelte:head>
	<title>Puzzles · AirChess</title>
	<meta
		name="description"
		content="Free rated chess puzzles from the Lichess puzzle database, by theme and level."
	/>
</svelte:head>

<h1 class="visually-hidden">Puzzles</h1>

<div class="puzzles">
	<div class="board">
		{#if puzzle}
			<PuzzlePlayer
				bind:this={player}
				{puzzle}
				{onDone}
				label="Puzzle, rated {puzzle.rating}. Find the best move."
			/>
		{:else}
			<div class="placeholder" aria-busy={loading}>
				{#if loading}<p>Loading a puzzle…</p>{/if}
			</div>
		{/if}
	</div>

	<aside class="panel side" aria-label="Puzzle">
		<div class="rating">
			<p class="muted">Your puzzle rating</p>
			<p class="big num">{shownRating}{isProvisional(rating) ? '?' : ''}</p>
			{#if isProvisional(rating)}
				<p class="muted small">Provisional until you have played more puzzles.</p>
			{/if}
		</div>

		<div class="status" aria-live="polite">
			{#if error}
				<p class="msg bad" role="alert">{error}</p>
				<button class="btn btn-primary" type="button" onclick={next}>Try again</button>
			{:else if empty}
				<p class="msg">
					No more {themeName(theme).toLowerCase()} puzzles near your rating. Pick another theme.
				</p>
			{:else if puzzle}
				{#if !rated}<p class="muted small">
						{page.url.searchParams.get('daily') ? "Today's puzzle" : 'Practice'}, unrated
					</p>{/if}
				{#if result}
					{#if result.solved}
						<p class="msg good">Solved{rated ? `: ${sign(result.change)}` : ''}</p>
					{:else}
						<p class="msg bad">Not this time{rated ? `: ${sign(result.change)}` : ''}</p>
					{/if}
				{:else}
					<p>
						Find the best move for <strong>
							{puzzle.fen.split(' ')[1] === 'w' ? 'Black' : 'White'}
						</strong>.
					</p>
				{/if}
				<p class="muted small">Puzzle rated <span class="num">{puzzle.rating}</span></p>
			{/if}
		</div>

		{#if puzzle}
			<div class="row">
				<button class="btn btn-primary" type="button" onclick={next} disabled={loading}>
					{result ? 'Next puzzle' : 'Skip'}
				</button>
				{#if result}
					<button class="btn btn-quiet" type="button" onclick={() => player?.showSolution()}>
						Show solution
					</button>
					<button
						class="btn btn-quiet"
						type="button"
						onclick={() => {
							result = null;
							player?.retry();
						}}
						disabled={rated}
					>
						Try again
					</button>
					<button class="btn btn-quiet" type="button" onclick={analyse}>Analyse</button>
				{/if}
			</div>
		{/if}

		<label class="field">
			<span>Theme</span>
			<select bind:value={theme} onchange={changeTheme}>
				<option value="">Any theme, at my level</option>
				{#each FILTER_THEMES as t (t)}
					<option value={t}>{themeName(t)}</option>
				{/each}
			</select>
		</label>

		<a class="updraft" href="/puzzles/updraft">
			<strong>Updraft</strong>
			<span class="muted small">
				Solve as many as you can against the clock. Each one lifts you higher.
			</span>
		</a>

		<section aria-labelledby="hist-title">
			<h2 id="hist-title">Recent puzzles</h2>
			{#if history.length === 0}
				<p class="muted small">Puzzles you solve are saved on this device, with your rating.</p>
			{:else}
				<ul class="hist">
					{#each history as h (h.id + h.updatedAt)}
						<li>
							<span class="dot" class:ok={h.solved} aria-hidden="true"></span>
							<span>{h.solved ? 'Solved' : 'Missed'}</span>
							<span class="muted num">{h.puzzleRating}</span>
							<span class="num change">
								{sign(Math.round(h.ratingAfter) - Math.round(h.ratingBefore))}
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
		<p class="credit">Puzzles from the Lichess puzzle database (CC0).</p>
	</aside>
</div>

<style>
	.puzzles {
		display: grid;
		grid-template-columns:
			minmax(0, min(100%, calc(100dvh - var(--header-h) - 80px), 640px))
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

	.side {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-4);
		align-content: start;
	}

	.muted {
		color: var(--text-muted);
	}

	.small {
		font-size: var(--text-sm);
	}

	.big {
		font-size: var(--text-2xl);
		font-weight: 600;
		line-height: 1.1;
	}

	.status {
		display: grid;
		gap: var(--space-1);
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
	}

	.field {
		display: grid;
		gap: var(--space-1);
		font-size: var(--text-sm);
		font-weight: 500;
	}

	.updraft {
		display: grid;
		gap: 2px;
		padding: var(--space-3);
		border-radius: var(--radius-control);
		background: linear-gradient(to top, var(--surface-2), var(--surface-hover));
		color: var(--text);
		text-decoration: none;
		box-shadow: inset 0 0 0 1px var(--control-border);
	}

	.updraft:hover strong {
		text-decoration: underline;
	}

	h2 {
		font-size: var(--text-md);
	}

	.hist {
		list-style: none;
		margin: var(--space-2) 0 0;
		padding: 0;
		display: grid;
		gap: 2px;
		font-size: var(--text-sm);
	}

	.hist li {
		display: grid;
		grid-template-columns: 10px 1fr auto 3rem;
		align-items: center;
		gap: var(--space-2);
	}

	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--label-mistake);
	}

	.dot.ok {
		background: var(--label-best);
	}

	.change {
		text-align: right;
	}

	.credit {
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	@media (max-width: 900px) {
		.puzzles {
			grid-template-columns: minmax(0, 1fr);
			padding: var(--space-2);
		}

		.board {
			width: 100%;
			max-width: 620px;
			justify-self: center;
		}
	}
</style>
