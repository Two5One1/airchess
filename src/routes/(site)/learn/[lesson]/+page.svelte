<script lang="ts">
	import { page } from '$app/state';
	import { chessgroundDests } from 'chessops/compat';
	import type { Dests, Key } from 'chessground/types';
	import type { DrawShape } from 'chessground/draw';
	import Board, { type Promotion } from '#lib/board/Board.svelte';
	import { LESSONS, type FindTask, type SunsTask } from '#lib/learn/lessons.js';
	import { accepts, fenAfter, sunsDests, sunsDone, sunsMove } from '#lib/learn/rules.js';
	import { saveTaskDone, SUN_SVG } from '#lib/learn/progress.js';
	import { positionFromFen } from '#lib/chess/material.js';
	import { sky } from '#lib/sky/moments.svelte.js';
	import { playSound } from '#lib/sound/sound.js';

	const lesson = $derived(LESSONS.find((l) => l.id === page.params.lesson) ?? null);
	const nextLesson = $derived(lesson ? (LESSONS[LESSONS.indexOf(lesson) + 1] ?? null) : null);

	let index = $state(0);
	let phase = $state<'trying' | 'right' | 'wrong'>('trying');
	let message = $state('');
	let hint = $state(0);
	// Suns tasks
	let placement = $state('');
	let collected = $state<string[]>([]);
	let moves = $state(0);
	// Find tasks
	let shownFen = $state<string | null>(null);

	const task = $derived(lesson?.tasks[index] ?? null);
	const finished = $derived(lesson !== null && index >= lesson.tasks.length);

	function reset() {
		phase = 'trying';
		message = '';
		hint = 0;
		collected = [];
		moves = 0;
		shownFen = null;
		if (task?.kind === 'suns') placement = task.placement;
	}

	// ?task=3 opens a lesson at its third task, so the lesson list can resume where you left off.
	$effect(() => {
		const total = lesson?.tasks.length ?? 0;
		const asked = Number(page.url.searchParams.get('task'));
		index = Number.isInteger(asked) && asked >= 1 && asked <= total ? asked - 1 : 0;
	});

	$effect(() => {
		void index;
		void task;
		reset();
	});

	// Until the task's own effect runs, fall back to its starting placement.
	const current = $derived(task?.kind === 'suns' ? placement || task.placement : '');

	const boardFen = $derived.by(() => {
		if (!task) return '8/8/8/8/8/8/8/8 w - - 0 1';
		if (task.kind === 'suns') return `${current} w - - 0 1`;
		return shownFen ?? task.fen;
	});

	const dests = $derived.by((): Dests => {
		if (!task || phase !== 'trying') return new Map();
		if (task.kind === 'suns') return sunsDests(current) as Dests;
		return chessgroundDests(positionFromFen(task.fen)) as Dests;
	});

	const turn = $derived(task?.kind === 'find' ? positionFromFen(task.fen).turn : 'white');

	const shapes = $derived.by((): DrawShape[] => {
		if (!task) return [];
		if (task.kind === 'suns') {
			return task.suns
				.filter((s) => !collected.includes(s))
				.map((s) => ({ orig: s as Key, customSvg: { html: SUN_SVG } }));
		}
		if (hint >= 2)
			return [
				{ orig: task.hint.slice(0, 2) as Key, dest: task.hint.slice(2, 4) as Key, brush: 'green' }
			];
		if (hint === 1) return [{ orig: task.hint.slice(0, 2) as Key, brush: 'green' }];
		return [];
	});

	async function succeed(text: string) {
		phase = 'right';
		message = text;
		sky.play('great');
		const lastTask = lesson !== null && index + 1 >= lesson.tasks.length;
		playSound(lastTask ? 'win' : 'solved');
		if (lesson) await saveTaskDone(lesson.id, index + 1);
		if (lastTask) sky.play('clear');
	}

	function onMove(orig: Key, dest: Key, promotion?: Promotion) {
		if (!task || phase !== 'trying') return;
		if (task.kind === 'suns') {
			const t = task as SunsTask;
			placement = sunsMove(current, orig, dest);
			moves++;
			const gotSun = t.suns.includes(dest) && !collected.includes(dest);
			if (gotSun) collected = [...collected, dest];
			if (sunsDone(placement, new Set(collected), t.suns)) {
				succeed(
					t.suns.length
						? `All suns collected in ${moves} ${moves === 1 ? 'move' : 'moves'}.`
						: `Done in ${moves} ${moves === 1 ? 'move' : 'moves'}.`
				);
			} else if (gotSun) playSound('star');
			return;
		}
		const t = task as FindTask;
		const uci = orig + dest + (promotion ?? '');
		if (accepts(t.fen, uci, t.accept)) {
			shownFen = fenAfter(t.fen, uci);
			succeed(t.done ? `Correct. ${t.done}` : 'Correct.');
		} else {
			phase = 'wrong';
			playSound('wrong');
			message = t.wrong?.[uci] ?? 'Not quite. Try again.';
			shownFen = fenAfter(t.fen, uci);
			setTimeout(() => {
				if (phase === 'wrong') {
					shownFen = null;
					phase = 'trying';
				}
			}, 1400);
		}
	}
</script>

<svelte:head>
	<title>{lesson ? `${lesson.title} · Flight School` : 'Lesson not found'} · AirChess</title>
</svelte:head>

{#if !lesson}
	<div class="panel box">
		<h1>Lesson not found</h1>
		<p><a class="btn btn-primary" href="/learn">All lessons</a></p>
	</div>
{:else if finished}
	<div class="panel box">
		<h1>{lesson.title}: finished</h1>
		<p>You completed every task in this lesson.</p>
		<div class="row">
			{#if nextLesson}
				<a class="btn btn-primary" href="/learn/{nextLesson.id}">Next: {nextLesson.title}</a>
			{/if}
			<a class="btn btn-quiet" href="/learn">All lessons</a>
			<button class="btn btn-quiet" type="button" onclick={() => (index = 0)}>Do it again</button>
		</div>
	</div>
{:else if task}
	<div class="lesson">
		<div class="board">
			<Board
				fen={boardFen}
				orientation="white"
				turnColor={turn}
				{dests}
				movableColor={phase === 'trying' ? turn : undefined}
				{shapes}
				label="{lesson.title}, task {index + 1}"
				{onMove}
			/>
		</div>
		<aside class="panel side" aria-label="Task">
			<p class="muted small"><a href="/learn">Flight School</a> · {lesson.title}</p>
			<p class="count small">
				Task <span class="num">{index + 1}</span> of <span class="num">{lesson.tasks.length}</span>
			</p>
			{#if index === 0}<p class="intro">{lesson.intro}</p>{/if}
			<h1 class="task">{task.text}</h1>
			{#if task.kind === 'suns' && task.suns.length}
				<p class="muted small">
					Suns collected: <span class="num">{collected.length}</span> of
					<span class="num">{task.suns.length}</span>
				</p>
			{/if}
			<div aria-live="polite">
				{#if phase === 'right'}
					<p class="msg good">{message}</p>
				{:else if phase === 'wrong'}
					<p class="msg bad">{message}</p>
				{/if}
			</div>
			<div class="row">
				{#if phase === 'right'}
					<button class="btn btn-primary" type="button" onclick={() => index++}>
						{index + 1 < lesson.tasks.length ? 'Next task' : 'Finish lesson'}
					</button>
				{:else}
					{#if task.kind === 'find'}
						<button
							class="btn btn-quiet"
							type="button"
							onclick={() => (hint = Math.min(2, hint + 1))}
							disabled={hint >= 2}
						>
							{hint === 0 ? 'Hint' : 'Show the move'}
						</button>
					{/if}
					<button class="btn btn-quiet" type="button" onclick={reset}>Start the task again</button>
				{/if}
			</div>
		</aside>
	</div>
{/if}

<style>
	.box {
		max-width: 34rem;
		margin: var(--space-8) auto 0;
		padding: var(--space-6) var(--space-5);
		display: grid;
		gap: var(--space-3);
	}

	.lesson {
		display: grid;
		grid-template-columns:
			minmax(0, min(100%, calc(100dvh - var(--header-h) - 80px), 620px))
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

	.side {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-5);
		align-content: start;
	}

	.muted {
		color: var(--text-muted);
	}

	.small {
		font-size: var(--text-sm);
	}

	.count {
		font-weight: 500;
	}

	.intro {
		color: var(--text-muted);
	}

	.task {
		font-size: var(--text-lg);
		font-weight: 600;
		line-height: 1.35;
	}

	.msg {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		font-weight: 500;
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

	@media (max-width: 900px) {
		.lesson {
			grid-template-columns: minmax(0, 1fr);
			padding: var(--space-2);
		}

		.board {
			max-width: 620px;
			width: 100%;
			justify-self: center;
		}

		.side {
			padding: var(--space-4);
		}
	}
</style>
