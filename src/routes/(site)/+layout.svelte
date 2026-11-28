<script lang="ts">
	import SiteHeader from '#lib/layout/SiteHeader.svelte';
	import SiteFooter from '#lib/layout/SiteFooter.svelte';
	import PhoneBar from '#lib/layout/PhoneBar.svelte';
	import BackgroundWork from '#lib/accounts/BackgroundWork.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<BackgroundWork />
<SiteHeader />

<main id="main" tabindex="-1">
	{@render children()}
</main>

<SiteFooter />
<PhoneBar />

<style>
	main {
		display: block;
		min-height: calc(100dvh - var(--header-h) - 160px);
	}

	main:focus {
		outline: none;
	}
</style>
