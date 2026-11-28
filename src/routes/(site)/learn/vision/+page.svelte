<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import type { Dests, Key } from 'chessground/types';
	import type { DrawShape } from 'chessground/draw';
	import Board from '#lib/board/Board.svelte';
	import { knightDistance, knightPlacement, nameChoices, randomSquare } from '#lib/learn/vision.js';
	import { sunsDests } from '#lib/learn/rules.js';
	import { SUN_SVG } from '#lib/learn/progress.js';
	import { db } from '#lib/db.js';
	import { playSound } from '#lib/sound/sound.js';

	type Drill = 'find' | 'name' | 'knight';
	const DRILLS: { id: Drill; name: string; how: string }[] = [
		{
			id: 'find',
			name: 'Find the square',
			how: 'A square name appears. Tap that square as fast as you can. 30 seconds.'
		},
		{ id: 'name', name: 'Name the square', how: 'A square lights up. Pick its name. 30 seconds.' },
		{
			id: 'knight',
			name: 'Knight route',
			how: 'Take the knight to the sun in as few moves as possible. 10 rounds.'
		}
	];
	const SECONDS = 30;
	const ROUNDS = 10;
	const EMPTY = '8/8/8/8/8/8/8/8 w - - 0 1';

	let drill = $state<Drill>('find');
	let side = $state<'white' | 'black'>('white');
	let running = $state(false);
	let finished = $state(false);
	let score = $state(0);
	let timeLeft = $state(SECONDS);
	let target = $state('');
	let choices = $state<string[]>([]);
	let flash = $state<{ square: string; ok: boolean } | null>(null);
	let best = $state<Record<string, number>>({});
	let timer: ReturnType<typeof setInterval> | undefined;

	// Knight route
	let knightAt = $state('');
	let round = $state(0);
	let movesUsed = $state(0);
	let fewest = $state(0);

	const bestKey = $derived(`vision:best:${drill}${drill === 'knight' ? '' : `:${side}`}`);

	onMount(async () => {
		const rows = await db.kv.where('key').startsWith('vision:best:').toArray();
		best = Object.fromEntries(rows.map((r) => [r.key, r.value as number]));
	});
	onDestroy(() => clearInterval(timer));

	function nextKnightRound() {
		const from = randomSquare();
		let to = randomSquare(Math.random, from);
		while (knightDistance(from, to) < 2) to = randomSquare(Math.random, from);
		knightAt = from;
		target = to;
		movesUsed = 0;
		fewest = knightDistance(from, to);
	}

	function nextTarget() {
		target = randomSquare(Math.random, target);
		if (drill === 'name') choices = nameChoices(target);
	}

	function start() {
		score = 0;
		finished = false;
		running = true;
		flash = null;
		clearInterval(timer);
		if (drill === 'knight') {
			round = 1;
			nextKnightRound();
			return;
		}
		timeLeft = SECONDS;
		nextTarget();
		timer = setInterval(() => {
			timeLeft--;
			if (timeLeft <= 0) stop();
		}, 1000);
	}

	async function stop() {
		clearInterval(timer);
		running = false;
		finished = true;
		playSound(score > (best[bestKey] ?? 0) ? 'win' : 'done');
		if (score > (best[bestKey] ?? 0)) {
			best[bestKey] = score;
			await db.kv.put({ key: bestKey, value: score, updatedAt: Date.now() });
		}
	}

	function onSquare(key: Key) {
		if (!running || drill !== 'find') return;
		const ok = key === target;
		if (ok) score++;
		playSound(ok ? 'star' : 'wrong');
		flash = { square: key, ok };
		nextTarget();
	}

	function onName(choice: string) {
		if (!running) return;
		const ok = choice === target;
		if (ok) score++;
		playSound(ok ? 'star' : 'wrong');
		flash = { square: target, ok };
		nextTarget();
	}

	function onKnightMove(orig: Key, dest: Key) {
		if (!running) return;
		knightAt = dest;
		movesUsed++;
		if (dest === target) {
			if (movesUsed === fewest) score++;
			if (movesUsed === fewest && round < ROUNDS) playSound('solved');
			flash = { square: dest, ok: movesUsed === fewest };
			if (round >= ROUNDS) stop();
			else {
				round++;
				nextKnightRound();
			}
		}
	}

	const shapes = $derived.by((): DrawShape[] => {
		const out: DrawShape[] = [];
		if (drill === 'name' && running && target) out.push({ orig: target as Key, brush: 'blue' });
		if (drill === 'knight' && running && target)
			out.push({ orig: target as Key, customSvg: { html: SUN_SVG } });
		return out;
	});

	const knightDests = $derived(
		drill === 'knight' && running && knightAt
			? (sunsDests(knightPlacement(knightAt)) as Dests)
			: new Map()
	);
</script>

<svelte:head>
	<title>Board Vision · Flight School · AirChess</title>
</svelte:head>

<div class="vision">
	<div class="board">
		<Board
			fen={drill === 'knight' && knightAt ? `${knightPlacement(knightAt)} w - - 0 1` : EMPTY}
			orientation={drill === 'knight' ? 'white' : side}
			turnColor="white"
			dests={knightDests}
			movableColor={drill === 'knight' && running ? 'white' : undefined}
			coordinates={!running || drill === 'knight'}
			{shapes}
			label="Board Vision drill board"
			{onSquare}
			onMove={onKnightMove}
		/>
	</div>

	<aside class="panel side" aria-label="Drill">
		<p class="muted small"><a href="/learn">Flight School</a> · Board Vision</p>
		<h1>Board Vision</h1>

		{#if !running}
			<div class="tabs" role="radiogroup" aria-label="Drill">
				{#each DRILLS as d (d.id)}
					<label class:on={drill === d.id}>
						<input type="radio" name="drill" value={d.id} bind:group={drill} />
						{d.name}
					</label>
				{/each}
			</div>
			<p>{DRILLS.find((d) => d.id === drill)!.how}</p>
			{#if drill !== 'knight'}
				<fieldset>
					<legend>Board seen from</legend>
					<label class="opt">
						<input type="radio" name="side" value="white" bind:group={side} /> White
					</label>
					<label class="opt">
						<input type="radio" name="side" value="black" bind:group={side} /> Black
					</label>
				</fieldset>
			{/if}
			<p class="muted small">Best: <span class="num">{best[bestKey] ?? 0}</span></p>
			{#if finished}
				<p class="msg" aria-live="polite">
					{#if drill === 'knight'}
						You found the shortest route in <span class="num">{score}</span> of
						<span class="num">{ROUNDS}</span> rounds.
					{:else}
						Score: <span class="num">{score}</span>
					{/if}
				</p>
			{/if}
			<button class="btn btn-primary" type="button" onclick={start}>
				{finished ? 'Go again' : 'Start'}
			</button>
		{:else}
			<div class="hud">
				{#if drill === 'knight'}
					<p>Round <span class="num">{round}</span> of <span class="num">{ROUNDS}</span></p>
					<p>
						Moves: <span class="num">{movesUsed}</span>
						<span class="muted">(shortest is {fewest})</span>
					</p>
				{:else}
					<p class="clock num">0:{String(Math.max(0, timeLeft)).padStart(2, '0')}</p>
					<p>Score: <span class="num">{score}</span></p>
				{/if}
			</div>
			{#if drill === 'find'}
				<p class="target num" aria-live="assertive">{target}</p>
			{:else if drill === 'name'}
				<div class="choices">
					{#each choices as c (c)}
						<button class="btn btn-quiet choice num" type="button" onclick={() => onName(c)}>
							{c}
						</button>
					{/each}
				</div>
			{:else}
				<p>Take the knight to the sun on <strong>{target}</strong>.</p>
			{/if}
			<p class="feedback" aria-live="polite">
				{#if flash}{flash.ok
						? 'Right'
						: drill === 'knight'
							? 'Reached, but not by the shortest route'
							: `No, that was ${flash.square}`}{/if}
			</p>
			<button class="btn btn-quiet" type="button" onclick={stop}>Stop</button>
		{/if}
	</aside>
</div>

<style>
	.vision {
		display: grid;
		grid-template-columns:
			minmax(0, min(100%, calc(100dvh - var(--header-h) - 80px), 600px))
			minmax(280px, 360px);
		gap: var(--space-5);
		justify-content: center;
		align-items: start;
		padding: var(--space-4);
	}

	.board {
		box-shadow: var(--shadow-float);
		border-radius: var(--radius-board);
	}

	.side {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-5);
		align-content: start;
	}

	h1 {
		font-size: var(--text-xl);
	}

	.muted {
		color: var(--text-muted);
	}

	.small {
		font-size: var(--text-sm);
	}

	.tabs {
		display: grid;
		gap: var(--space-1);
	}

	.tabs label {
		display: flex;
		align-items: center;
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border-radius: var(--radius-control);
		cursor: pointer;
		box-shadow: inset 0 0 0 1px var(--divider);
		font-weight: 500;
	}

	.tabs label.on {
		box-shadow: inset 0 0 0 2px var(--action);
		background: var(--surface-2);
	}

	.tabs input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}

	.tabs label:has(input:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		display: flex;
		gap: var(--space-4);
		flex-wrap: wrap;
	}

	legend {
		font-weight: 600;
		margin-bottom: var(--space-1);
	}

	.opt {
		display: inline-flex;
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

	.msg {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		font-weight: 600;
	}

	.hud {
		display: flex;
		justify-content: space-between;
		gap: var(--space-3);
		font-weight: 500;
	}

	.clock {
		font-size: var(--text-lg);
		font-weight: 600;
	}

	.target {
		font-size: clamp(3rem, 2rem + 4vw, 5rem);
		font-weight: 600;
		line-height: 1;
		text-align: center;
		padding: var(--space-3) 0;
	}

	.choices {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
	}

	.choice {
		font-size: var(--text-lg);
		min-height: 56px;
	}

	.feedback {
		min-height: 1.5em;
		color: var(--text-muted);
	}

	@media (max-width: 900px) {
		.vision {
			grid-template-columns: minmax(0, 1fr);
			padding: var(--space-2);
		}

		.board {
			max-width: 600px;
			width: 100%;
			justify-self: center;
		}

		.side {
			padding: var(--space-4);
			order: -1;
		}
	}
</style>
