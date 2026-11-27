<script lang="ts">
	import LabelIcon from './LabelIcon.svelte';
	import { LABELS, type MoveLabel } from './labels';

	/** The round badge shown on the board and in the move list. Glyph if the label has one, icon otherwise. */
	let { label, size = 22 }: { label: MoveLabel; size?: number } = $props();
	const info = $derived(LABELS[label]);
</script>

<span
	class="badge"
	style:--size="{size}px"
	style:--fill="var(--label-{label})"
	style:--mark="var(--label-{label}-mark)"
	style:--ring="var(--label-{label}-ring, var(--label-{label}))"
	role="img"
	aria-label={info.name}
	title={info.name}
>
	{#if info.glyph}
		<span class="glyph" aria-hidden="true">{info.glyph}</span>
	{:else}
		<span class="icon" style:--icon-backdrop="var(--label-{label})">
			<LabelIcon {label} size={Math.round(size * 0.68)} />
		</span>
	{/if}
</span>

<style>
	.badge {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: var(--size);
		height: var(--size);
		border-radius: 50%;
		background: var(--fill);
		color: var(--mark);
		box-shadow: inset 0 0 0 1.5px var(--ring);
	}

	.glyph {
		font-weight: 600;
		font-size: calc(var(--size) * 0.5);
		line-height: 1;
		letter-spacing: -0.04em;
	}

	.icon {
		display: grid;
	}
</style>
