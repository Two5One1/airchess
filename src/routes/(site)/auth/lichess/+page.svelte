<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { finishLichessSignIn, LichessAuthError } from '#lib/lichess/auth.js';

	let error = $state<string | null>(null);

	onMount(async () => {
		try {
			const next = await finishLichessSignIn(new URLSearchParams(location.search));
			await goto(next, { replaceState: true });
		} catch (e) {
			error =
				e instanceof LichessAuthError
					? e.message
					: 'Something went wrong while connecting Lichess. Try again.';
		}
	});
</script>

<svelte:head>
	<title>Connecting Lichess · AirChess</title>
</svelte:head>

<div class="panel box" aria-live="polite">
	{#if error}
		<h1>Lichess is not connected</h1>
		<p>{error}</p>
		<p><a class="btn btn-primary" href="/analyse">Back to the analysis board</a></p>
	{:else}
		<h1>Connecting Lichess…</h1>
		<p>Finishing the sign-in. You'll be back on the analysis board in a moment.</p>
	{/if}
</div>

<style>
	.box {
		max-width: 32rem;
		margin: var(--space-8) auto 0;
		padding: var(--space-6) var(--space-5);
		display: grid;
		gap: var(--space-3);
	}

	h1 {
		font-size: var(--text-xl);
	}
</style>
