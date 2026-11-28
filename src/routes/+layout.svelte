<script lang="ts">
	import '#lib/styles/base.css';
	import favicon from '#lib/assets/favicon.svg';
	import Sky from '#lib/sky/Sky.svelte';
	import { appearance } from '#lib/appearance.svelte.js';
	import { prefs } from '#lib/prefs.svelte.js';
	import { unlockSound } from '#lib/sound/sound.js';
	import { onMount } from 'svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => {
		appearance.start();
		prefs.apply();
		unlockSound();
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>AirChess</title>
</svelte:head>

<Sky />

{@render children()}
