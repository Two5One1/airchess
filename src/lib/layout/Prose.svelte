<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, children }: { title: string; children: Snippet } = $props();
</script>

<article class="prose panel">
	<h1>{title}</h1>
	{@render children()}
</article>

<style>
	.prose {
		max-width: 46rem;
		margin: var(--space-6) auto 0;
		padding: var(--space-6) var(--space-5);
		display: grid;
		gap: var(--space-4);
	}

	h1 {
		font-size: var(--text-2xl);
	}

	.prose :global(h2) {
		font-size: var(--text-xl);
		margin-top: var(--space-4);
	}

	.prose :global(p),
	.prose :global(li) {
		max-width: 65ch;
	}

	.prose :global(ul) {
		margin: 0;
		padding-left: 1.25rem;
		display: grid;
		gap: var(--space-2);
	}

	.prose :global(dl) {
		margin: 0;
		display: grid;
		gap: var(--space-3);
	}

	.prose :global(dt) {
		font-weight: 600;
	}

	.prose :global(dd) {
		margin: 0;
		color: var(--text-muted);
	}

	@media (max-width: 760px) {
		.prose {
			margin: var(--space-4) var(--space-3) 0;
			padding: var(--space-5) var(--space-4);
		}
	}
</style>
