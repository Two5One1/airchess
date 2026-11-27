<script lang="ts">
	import type { MoveLabel } from './labels';

	let { label, size = 24 }: { label: MoveLabel; size?: number } = $props();

	// One cloud outline shared by every weather icon, so they read as one family.
	const cloud = 'M6.6 18.5h10.2a3.7 3.7 0 0 0 .5-7.4 5.4 5.4 0 0 0-10.4-1A4.3 4.3 0 0 0 6.6 18.5z';
	const smallCloud = 'M5.4 20h7a2.6 2.6 0 0 0 .3-5.2 3.8 3.8 0 0 0-7.3-.7 3 3 0 0 0 0 5.9z';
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
	{#if label === 'brilliant'}
		<circle cx="15" cy="8.5" r="3.4" />
		<path d="M15 2.6v1.2M20.9 8.5h-1.2M19.2 4.3l-.85.85M10.8 4.3l.85.85" />
		<path
			d={smallCloud}
			transform="translate(1.5 -1)"
			fill="var(--icon-backdrop, var(--surface-1))"
		/>
	{:else if label === 'great'}
		<circle cx="7" cy="7" r="3" />
		<path d="M10.5 10.5l8 8M12.8 7.6l7.7 4.4M7.6 12.8l4.4 7.7" />
	{:else if label === 'best'}
		<circle cx="12" cy="12" r="8.5" />
		<path d="M8.2 12.3l2.6 2.6 5-5.3" />
	{:else if label === 'excellent'}
		<circle cx="10" cy="9.5" r="5.6" />
		<path
			d={smallCloud}
			transform="translate(6.5 -1.6) scale(0.9)"
			fill="var(--icon-backdrop, var(--surface-1))"
		/>
	{:else if label === 'good'}
		<path d={cloud} />
	{:else if label === 'book'}
		<path
			d="M12 6.5c-2-1.4-4.8-1.9-8-1.5v12.6c3.2-.4 6 .1 8 1.5 2-1.4 4.8-1.9 8-1.5V5c-3.2-.4-6 .1-8 1.5z"
		/>
		<path d="M12 6.5v12.6" />
	{:else if label === 'inaccuracy'}
		<path d={cloud} transform="translate(0 -3)" />
		<path d="M5 19h9M8 22h11" />
	{:else if label === 'mistake'}
		<path d={cloud} transform="translate(0 -4)" />
		<path d="M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3" />
	{:else if label === 'miss'}
		<path d="M3 9h10.5a2.5 2.5 0 1 0-2.5-2.5" />
		<path d="M3 13.5h15a2.8 2.8 0 1 1-2.8 2.8" />
		<path d="M3 18h6" />
	{:else if label === 'blunder'}
		<path d={cloud} transform="translate(0 -4)" />
		<path d="M12.5 15.5l-2.6 4h3.4l-2 3.5" />
	{:else}
		<path d="M4 12h14M13 6.5l5.5 5.5-5.5 5.5" />
	{/if}
</svg>
