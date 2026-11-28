<script lang="ts">
	import { appearance } from '#lib/appearance.svelte.js';
	import { playSound } from '#lib/sound/sound.js';

	const next = $derived(appearance.theme === 'day' ? 'Night' : 'Day');

	function flip() {
		appearance.toggle();
		playSound(appearance.theme === 'day' ? 'day' : 'night');
	}
</script>

<!-- A real switch: it flips between Day and Night and says which one is on. -->
<button
	class="switch"
	type="button"
	role="switch"
	aria-checked={appearance.theme === 'night'}
	aria-label="Night theme"
	title="Switch to {next}"
	onclick={flip}
>
	<span class="track">
		<span class="thumb">
			{#if appearance.theme === 'day'}
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="12" r="5" fill="#f2b33d" />
				</svg>
			{:else}
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M15.5 4.5a8 8 0 1 0 4 12.6A7 7 0 0 1 15.5 4.5z" fill="#f4ecd2" />
				</svg>
			{/if}
		</span>
	</span>
	<span class="text">{appearance.theme === 'day' ? 'Day' : 'Night'}</span>
</button>

<style>
	.switch {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap);
		padding: 0 var(--space-2);
		border: 0;
		border-radius: var(--radius-control);
		background: transparent;
		color: var(--text);
		font-weight: 500;
		cursor: pointer;
	}

	.switch:hover {
		background: var(--surface-hover);
	}

	.track {
		position: relative;
		width: 46px;
		height: 26px;
		border-radius: 13px;
		background: linear-gradient(to right, #9fd0f5, #d8ecfa);
		box-shadow: inset 0 0 0 1px var(--control-border);
	}

	:global([data-theme='night']) .track {
		background: linear-gradient(to right, #0a1530, #22335e);
	}

	.thumb {
		position: absolute;
		top: 3px;
		left: 3px;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: var(--surface-1);
		box-shadow: 0 0 0 1px var(--control-border);
		transition: translate 200ms var(--ease-out);
		display: grid;
		place-items: center;
	}

	:global([data-theme='night']) .thumb {
		translate: 20px 0;
	}

	.thumb svg {
		width: 16px;
		height: 16px;
	}

	@media (max-width: 520px) {
		.text {
			display: none;
		}
	}
</style>
