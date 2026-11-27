<script lang="ts">
	import { onMount } from 'svelte';
	import { LESSONS } from '#lib/learn/lessons.js';
	import { loadProgress, type Progress } from '#lib/learn/progress.js';

	let progress = $state<Progress>({});
	onMount(async () => {
		progress = await loadProgress();
	});

	const nextLesson = $derived(LESSONS.find((l) => (progress[l.id] ?? 0) < l.tasks.length) ?? null);
</script>

<svelte:head>
	<title>Flight School · AirChess</title>
	<meta
		name="description"
		content="Free interactive chess lessons: how the pieces move, checkmate, special moves, tactics and basic endgames."
	/>
</svelte:head>

<div class="page">
	<header class="head">
		<h1>Flight School</h1>
		<p class="muted">
			Short lessons, each one a few tasks on the board. Your progress is saved on this device.
		</p>
	</header>

	<ol class="lessons">
		{#each LESSONS as l, i (l.id)}
			{@const done = progress[l.id] ?? 0}
			{@const complete = done >= l.tasks.length}
			<li class="panel" class:next={nextLesson?.id === l.id}>
				<span class="n num" aria-hidden="true">{i + 1}</span>
				<div class="body">
					<h2>
						<a href="/learn/{l.id}{done > 0 && !complete ? `?task=${done + 1}` : ''}">{l.title}</a>
					</h2>
					<p class="muted small">{l.intro}</p>
				</div>
				<p class="state small" aria-label="{done} of {l.tasks.length} tasks done">
					{#if complete}
						<span class="done">Finished</span>
					{:else}
						<span class="num">{done}</span>/<span class="num">{l.tasks.length}</span>
					{/if}
				</p>
			</li>
		{/each}
	</ol>

	<a class="panel vision" href="/learn/vision">
		<strong>Board Vision</strong>
		<span class="muted small">
			Quick drills to learn the squares by heart: find a square, name a square, and route a knight.
		</span>
	</a>
</div>

<style>
	.page {
		max-width: 820px;
		margin: 0 auto;
		padding: var(--space-6) var(--space-4) 0;
		display: grid;
		gap: var(--space-4);
	}

	.head {
		display: grid;
		gap: var(--space-2);
	}

	h1 {
		font-size: var(--text-2xl);
	}

	h2 {
		font-size: var(--text-lg);
	}

	h2 a {
		color: var(--text);
		text-decoration: none;
	}

	h2 a:hover {
		text-decoration: underline;
	}

	/* The whole row is the link's hit area. */
	h2 a::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.muted {
		color: var(--text-muted);
	}

	.small {
		font-size: var(--text-sm);
	}

	.lessons {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-2);
	}

	.lessons li {
		position: relative;
		display: grid;
		grid-template-columns: 2.5rem minmax(0, 1fr) auto;
		gap: var(--space-3);
		align-items: center;
		padding: var(--space-3) var(--space-4);
	}

	.lessons li:hover {
		background: var(--surface-hover);
	}

	.lessons li:has(a:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.next {
		box-shadow: inset 0 0 0 2px var(--action);
	}

	.n {
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 50%;
		background: var(--surface-2);
		font-weight: 600;
	}

	.body {
		display: grid;
		gap: 2px;
	}

	.done {
		font-weight: 600;
		color: var(--text);
	}

	.vision {
		display: grid;
		gap: 2px;
		padding: var(--space-4);
		color: var(--text);
		text-decoration: none;
	}

	.vision:hover strong {
		text-decoration: underline;
	}
</style>
