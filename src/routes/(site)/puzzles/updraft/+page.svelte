<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import PuzzlePlayer from '#lib/puzzles/PuzzlePlayer.svelte';
	import { pickPuzzle, type Puzzle } from '#lib/puzzles/data.js';
	import { db } from '#lib/db.js';
	import { sky } from '#lib/sky/moments.svelte.js';
	import { playSound } from '#lib/sound/sound.js';

	/**
	 * Updraft: solve as many puzzles as possible before the clock runs out (plan section 6.7).
	 * Puzzles start easy and get harder with every solve. Three misses end the run early.
	 */
	const START_RATING = 600;
	const STEP = 70;
	const MAX_MISSES = 3;
	const BEST_KEY = (m: number) => `updraft:best:${m}`;

	type Phase = 'setup' | 'running' | 'over';
	let phase = $state<Phase>('setup');
	let minutes = $state(3);
	let timeLeft = $state(0);
	let solved = $state(0);
	let misses = $state(0);
	let puzzle = $state<Puzzle | null>(null);
	let missed = $state<Puzzle[]>([]);
	let best = $state<Record<number, number>>({ 3: 0, 5: 0 });
	let newBest = $state(false);
	let loadError = $state(false);
	let timer: ReturnType<typeof setInterval> | undefined;
	const seen = new Set<string>();

	onMount(async () => {
		for (const m of [3, 5]) {
			const v = (await db.kv.get(BEST_KEY(m)))?.value;
			if (typeof v === 'number') best[m] = v;
		}
	});

	onDestroy(() => {
		clearInterval(timer);
		sky.altitude = 0;
	});

	async function nextPuzzle() {
		const p = await pickPuzzle(START_RATING + solved * STEP, { exclude: seen }).catch(() => null);
		if (!p) {
			loadError = true;
			end();
			return;
		}
		seen.add(p.id);
		puzzle = p;
	}

	async function start() {
		solved = 0;
		misses = 0;
		missed = [];
		newBest = false;
		loadError = false;
		sky.altitude = 0;
		timeLeft = minutes * 60;
		await nextPuzzle();
		phase = 'running';
		playSound('start');
		clearInterval(timer);
		timer = setInterval(() => {
			timeLeft--;
			if (timeLeft === 10) playSound('lowTime');
			if (timeLeft <= 0) end();
		}, 1000);
	}

	async function onDone(ok: boolean) {
		if (phase !== 'running' || !puzzle) return;
		if (ok) {
			solved++;
			sky.altitude = solved;
		} else {
			misses++;
			missed = [...missed, puzzle];
			if (misses >= MAX_MISSES) {
				end();
				return;
			}
		}
		// A short pause so the last move is seen before the next puzzle.
		setTimeout(
			() => {
				if (phase === 'running') nextPuzzle();
			},
			ok ? 350 : 900
		);
	}

	async function end() {
		clearInterval(timer);
		phase = 'over';
		playSound(solved > (best[minutes] ?? 0) ? 'win' : 'done');
		if (solved > (best[minutes] ?? 0)) {
			best[minutes] = solved;
			newBest = true;
			await db.kv.put({ key: BEST_KEY(minutes), value: solved, updatedAt: Date.now() });
			sky.play('clear');
		}
		setTimeout(() => (sky.altitude = 0), 1200);
	}

	const clock = $derived(
		`${Math.floor(Math.max(0, timeLeft) / 60)}:${String(Math.max(0, timeLeft) % 60).padStart(2, '0')}`
	);
</script>

<svelte:head>
	<title>Updraft, timed puzzles · AirChess</title>
</svelte:head>

{#if phase === 'setup'}
	<section class="panel intro">
		<h1>Updraft</h1>
		<p>
			Solve as many puzzles as you can before the clock runs out. They start easy and get harder
			with every solve, and each one lifts you higher into the sky. Three misses end the run.
		</p>
		<fieldset>
			<legend>Time</legend>
			{#each [3, 5] as m (m)}
				<label class="opt">
					<input type="radio" name="minutes" value={m} bind:group={minutes} />
					{m} minutes
					<span class="muted">Best: <span class="num">{best[m] ?? 0}</span></span>
				</label>
			{/each}
		</fieldset>
		<button class="btn btn-primary" type="button" onclick={start}>Start Updraft</button>
		<a href="/puzzles">Back to rated puzzles</a>
	</section>
{:else if phase === 'running' && puzzle}
	<div class="run">
		<div class="board">
			<PuzzlePlayer {puzzle} {onDone} label="Updraft puzzle. Find the best move." />
		</div>
		<aside class="panel hud" aria-label="Updraft">
			<p class="clock num" aria-live="off" aria-label="Time left {clock}">{clock}</p>
			<p class="alt"><span class="num big">{solved}</span> <span class="muted">altitude</span></p>
			<p class="misses" aria-label="{misses} of {MAX_MISSES} misses used">
				{#each Array(MAX_MISSES) as _, i (i)}
					<span class="miss" class:used={i < misses}></span>
				{/each}
				<span class="muted small">misses</span>
			</p>
			<p class="muted small">
				Find the best move for {puzzle.fen.split(' ')[1] === 'w' ? 'Black' : 'White'}.
			</p>
			<button class="btn btn-quiet" type="button" onclick={end}>End run</button>
		</aside>
	</div>
{:else}
	<section class="panel intro">
		<h1>{newBest ? 'New personal best!' : 'Run over'}</h1>
		{#if loadError}
			<p class="muted">
				The run stopped because puzzles could not be loaded. Check your connection.
			</p>
		{/if}
		<p class="result"><span class="num big">{solved}</span> puzzles solved in {minutes} minutes</p>
		<p class="muted">Best for {minutes} minutes: <span class="num">{best[minutes]}</span></p>
		{#if missed.length}
			<h2>Puzzles you missed</h2>
			<ul class="missed">
				{#each missed as p (p.id)}
					<li><a href="/puzzles?id={p.id}&r={p.rating}">Try puzzle rated {p.rating} again</a></li>
				{/each}
			</ul>
		{/if}
		<div class="row">
			<button class="btn btn-primary" type="button" onclick={start}>Go again</button>
			<button class="btn btn-quiet" type="button" onclick={() => (phase = 'setup')}>
				Change time
			</button>
		</div>
	</section>
{/if}

<style>
	.intro {
		max-width: 36rem;
		margin: var(--space-7) auto 0;
		padding: var(--space-6) var(--space-5);
		display: grid;
		gap: var(--space-4);
		justify-items: start;
	}

	h1 {
		font-size: var(--text-2xl);
	}

	h2 {
		font-size: var(--text-md);
	}

	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		display: grid;
		gap: var(--space-1);
	}

	legend {
		font-weight: 600;
		margin-bottom: var(--space-1);
	}

	.opt {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap);
		cursor: pointer;
	}

	.opt input {
		width: 20px;
		height: 20px;
		margin: 0;
		accent-color: var(--action);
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
	}

	.run {
		display: grid;
		grid-template-columns:
			minmax(0, min(100%, calc(100dvh - var(--header-h) - 80px), 640px))
			minmax(220px, 280px);
		gap: var(--space-5);
		justify-content: center;
		align-items: start;
		padding: var(--space-4);
	}

	.board {
		box-shadow: var(--shadow-float);
		border-radius: var(--radius-board);
	}

	.hud {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
		justify-items: start;
	}

	.clock {
		font-size: var(--text-2xl);
		font-weight: 600;
	}

	.misses {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.miss {
		width: 14px;
		height: 14px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 2px var(--control-border);
	}

	.miss.used {
		background: var(--label-mistake);
		box-shadow: none;
	}

	.missed {
		margin: 0;
		padding-left: 1.2rem;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	@media (max-width: 900px) {
		.run {
			grid-template-columns: minmax(0, 1fr);
			padding: var(--space-2);
		}

		.hud {
			grid-template-columns: repeat(3, auto);
			align-items: center;
			order: -1;
		}

		.board {
			max-width: 620px;
			width: 100%;
			justify-self: center;
		}
	}
</style>
