<script lang="ts">
	import { page } from '$app/state';
	import SiteHeader from '#lib/layout/SiteHeader.svelte';
	import SiteFooter from '#lib/layout/SiteFooter.svelte';

	const missing = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{missing ? 'Page not found' : 'Something went wrong'} · AirChess</title>
</svelte:head>

<SiteHeader />
<main id="main" class="wrap">
	<div class="panel box">
		{#if missing}
			<h1>This page isn't here</h1>
			<p>The address may be mistyped, or the page may not be built yet.</p>
		{:else}
			<h1>Something went wrong</h1>
			<p>The page hit an error. Reloading usually fixes it. Your saved data is not affected.</p>
		{/if}
		<p><a class="btn btn-primary" href="/">Go to the home page</a></p>
	</div>
</main>
<SiteFooter />

<style>
	.wrap {
		padding: var(--space-8) var(--space-4) 0;
	}

	.box {
		max-width: 32rem;
		margin: 0 auto;
		padding: var(--space-6) var(--space-5);
		display: grid;
		gap: var(--space-3);
	}

	h1 {
		font-size: var(--text-xl);
	}
</style>
