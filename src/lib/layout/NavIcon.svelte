<script lang="ts">
	import type { NavIconName } from './nav';

	let { name, size = 22 }: { name: NavIconName; size?: number } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.8"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if name === 'review'}
		<!-- a horizon line with a rising curve: reviewing how a game went -->
		<path d="M3 17c3 0 4-6 7-6s3 4 6 4 3-7 5-9" />
		<path d="M3 21h18" />
	{:else if name === 'analyse'}
		<rect x="3.5" y="3.5" width="17" height="17" rx="2" />
		<path d="M3.5 12h17M12 3.5v17" />
		<path d="M7.5 7.5h0M16.5 16.5h0" stroke-width="3.2" />
	{:else if name === 'puzzles'}
		<!-- a jigsaw piece -->
		<path
			d="M4.5 8.5h3.6a2.4 2.4 0 1 1 4.8 0h3.6v3.6a2.4 2.4 0 1 1 0 4.8v3.6h-12v-3.6a2.4 2.4 0 1 0 0-4.8z"
		/>
	{:else if name === 'play'}
		<path
			d="M9 20h8l-1-5c2-1.6 2.6-4.4 1.2-6.6C16 6.4 13.6 5.4 11.4 6L10 3.5 8.6 7 6 9.6 7.4 11l2.2-.6.4 2.2L9 20z"
		/>
	{:else if name === 'learn'}
		<path d="M3 8.5L12 4l9 4.5-9 4.5z" />
		<path d="M7 10.5v4.5c3 2 7 2 10 0v-4.5" />
	{:else if name === 'insights'}
		<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
	{:else}
		<circle cx="12" cy="12" r="3" />
		<path
			d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"
		/>
	{/if}
</svg>
