<script lang="ts">
	let {
		onFirst,
		onPrev,
		onNext,
		onLast,
		onFlip,
		canBack,
		canForward
	}: {
		onFirst: () => void;
		onPrev: () => void;
		onNext: () => void;
		onLast: () => void;
		onFlip: () => void;
		canBack: boolean;
		canForward: boolean;
	} = $props();
</script>

<div class="controls" role="toolbar" aria-label="Move through the game">
	<button
		type="button"
		onclick={onFirst}
		disabled={!canBack}
		aria-label="First move"
		title="First move (Home)"
	>
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14M18 6l-8 6 8 6z" /></svg>
	</button>
	<button
		type="button"
		onclick={onPrev}
		disabled={!canBack}
		aria-label="Previous move"
		title="Previous move (Left arrow)"
	>
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 6l-8 6 8 6z" /></svg>
	</button>
	<button
		type="button"
		onclick={onNext}
		disabled={!canForward}
		aria-label="Next move"
		title="Next move (Right arrow)"
	>
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6l8 6-8 6z" /></svg>
	</button>
	<button
		type="button"
		onclick={onLast}
		disabled={!canForward}
		aria-label="Last move"
		title="Last move (End)"
	>
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5v14M6 6l8 6-8 6z" /></svg>
	</button>
	<button
		type="button"
		class="flip"
		onclick={onFlip}
		aria-label="Flip board"
		title="Flip board (F)"
	>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<path d="M7 4v14M7 18l-3-3M7 18l3-3M17 20V6M17 6l-3 3M17 6l3 3" />
		</svg>
	</button>
</div>

<style>
	.controls {
		display: grid;
		grid-template-columns: repeat(4, 1fr) auto;
		gap: var(--space-1);
	}

	button {
		display: grid;
		place-items: center;
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border: 1px solid var(--control-border);
		border-radius: var(--radius-control);
		background: var(--surface-1);
		color: var(--text);
		cursor: pointer;
	}

	button:hover:not(:disabled) {
		background: var(--surface-hover);
	}

	button:disabled {
		opacity: 0.45;
		cursor: default;
	}

	svg {
		width: 22px;
		height: 22px;
		fill: currentColor;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.flip svg {
		fill: none;
	}
</style>
