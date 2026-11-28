<script lang="ts">
	import { onMount } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { autosync } from './autosync.svelte.js';
	import { sync } from '#lib/sync/sync.svelte.js';

	/**
	 * What AirChess does each time it opens: sync with other devices first (they may already
	 * have fetched the newest games), then check linked accounts for new games and review them.
	 */
	onMount(() => {
		autosync.setPage(page.url.pathname);
		autosync.load();
		const first = sync.start();
		const wait = new Promise((r) => setTimeout(r, 8000));
		Promise.race([first, wait]).finally(() => autosync.check());
		const onVisible = () => autosync.resume();
		document.addEventListener('visibilitychange', onVisible);
		return () => document.removeEventListener('visibilitychange', onVisible);
	});

	// Before a page that needs the engine opens, background reviews let go of it.
	beforeNavigate(({ to }) => {
		if (to?.url) autosync.setPage(to.url.pathname);
	});
</script>
