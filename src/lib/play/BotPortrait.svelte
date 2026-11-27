<script lang="ts">
	import type { BotId } from './bots';

	/** Faceless weather portraits: the sky darkens and the weather grows as the bots get stronger. */
	let { bot, size = 64 }: { bot: BotId; size?: number } = $props();

	const SKIES: Record<BotId, [string, string]> = {
		breeze: ['#9fd0f5', '#e3f2fd'],
		drizzle: ['#8fb4d4', '#d9e6f2'],
		gust: ['#6fa3d6', '#c3dcf2'],
		squall: ['#6487ab', '#a9bfd6'],
		gale: ['#4c6a8f', '#8aa3c0'],
		tempest: ['#33496d', '#5d7293'],
		cyclone: ['#1e2f52', '#3c4f78'],
		hurricane: ['#0a1530', '#22335e']
	};

	const cloud = 'M14 40h22a7 7 0 0 0 1-13.9 10 10 0 0 0-19.2-2A8 8 0 0 0 14 40z';
	const sky = $derived(SKIES[bot]);
	const dark = $derived(['gale', 'tempest', 'cyclone', 'hurricane'].includes(bot));
</script>

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
	<defs>
		<linearGradient id="bot-sky-{bot}" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color={sky[0]} />
			<stop offset="1" stop-color={sky[1]} />
		</linearGradient>
		<clipPath id="bot-clip-{bot}"><circle cx="32" cy="32" r="32" /></clipPath>
	</defs>
	<g clip-path="url(#bot-clip-{bot})">
		<rect width="64" height="64" fill="url(#bot-sky-{bot})" />
		{#if bot === 'breeze'}
			<circle cx="44" cy="20" r="7" fill="#f2b33d" />
			<path
				d="M10 30c8-4 16 4 24 0M14 40c8-4 16 4 26 0"
				stroke="#ffffff"
				stroke-width="3"
				fill="none"
				stroke-linecap="round"
			/>
		{:else if bot === 'drizzle'}
			<path d={cloud} fill="#ffffff" transform="translate(4 -4)" />
			<path
				d="M24 42l-2 5M32 42l-2 5M40 42l-2 5"
				stroke="#4a6a8c"
				stroke-width="2.4"
				stroke-linecap="round"
			/>
		{:else if bot === 'gust'}
			<path d={cloud} fill="#ffffff" transform="translate(8 -6)" />
			<path
				d="M6 40h22a4 4 0 1 0-4-4M10 48h28"
				stroke="#ffffff"
				stroke-width="3"
				fill="none"
				stroke-linecap="round"
			/>
		{:else if bot === 'squall'}
			<path d={cloud} fill="#e8eef5" transform="translate(4 -6)" />
			<path
				d="M20 40l-4 8M28 40l-4 8M36 40l-4 8M44 40l-4 8"
				stroke="#ffffff"
				stroke-width="2.4"
				stroke-linecap="round"
			/>
		{:else if bot === 'gale'}
			<path
				d="M6 22h30a6 6 0 1 0-6-6M6 32h40a7 7 0 1 1-7 7M6 42h22"
				stroke="#e6edf7"
				stroke-width="3.2"
				fill="none"
				stroke-linecap="round"
			/>
		{:else if bot === 'tempest'}
			<path d={cloud} fill="#8a9bb8" transform="translate(4 -8)" />
			<path
				d="M34 34l-5 8h6l-4 8"
				stroke="#f2c66d"
				stroke-width="2.6"
				fill="none"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
			<path d="M20 36l-3 6M26 36l-3 6" stroke="#c9d6ea" stroke-width="2.2" stroke-linecap="round" />
		{:else if bot === 'cyclone'}
			<path
				d="M32 32m-4 0a4 4 0 1 1 8 0 9 9 0 1 1-18 0 14 14 0 1 1 28 0"
				stroke="#c9d6ea"
				stroke-width="3"
				fill="none"
				stroke-linecap="round"
			/>
		{:else}
			<path
				d="M32 32m-5 0a5 5 0 1 1 10 0 11 11 0 1 1-22 0 17 17 0 1 1 34 0 22 22 0 1 1-44 0"
				stroke="#c9d6ea"
				stroke-width="3"
				fill="none"
				stroke-linecap="round"
			/>
			<circle cx="32" cy="32" r="3" fill="#f2c66d" />
		{/if}
	</g>
	{#if !dark}
		<circle
			cx="32"
			cy="32"
			r="31.25"
			fill="none"
			stroke="rgb(19 36 61 / 0.35)"
			stroke-width="1.5"
		/>
	{/if}
</svg>
