<script lang="ts">
	/**
	 * The evaluation bar drawn as a sky: White's share is daylight, Black's share is night.
	 * whiteWin is White's win chance from 0 to 100.
	 */
	let {
		whiteWin,
		text,
		flipped = false
	}: { whiteWin: number; text: string; flipped?: boolean } = $props();

	const day = $derived(Math.max(2, Math.min(98, whiteWin)));
	const whiteAhead = $derived(whiteWin >= 50);
	const description = $derived(
		whiteWin === 50
			? 'Position is equal'
			: `${whiteAhead ? 'White' : 'Black'} is better, evaluation ${text}`
	);
</script>

<div class="bar" class:flipped role="img" aria-label={description}>
	<div class="night">
		<span class="star" style="top: 12%; left: 30%"></span>
		<span class="star" style="top: 28%; left: 65%"></span>
		<span class="star" style="top: 45%; left: 38%"></span>
	</div>
	<div class="day" style:height="{day}%">
		<span class="sun"></span>
	</div>
	<span class="value num" class:on-day={whiteAhead}>{text}</span>
</div>

<style>
	.bar {
		position: relative;
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		overflow: hidden;
		border-radius: var(--radius-board);
		box-shadow: inset 0 0 0 1px var(--control-border);
		background: linear-gradient(to bottom, var(--eval-night-top), var(--eval-night-bottom));
	}

	.bar.flipped {
		transform: rotate(180deg);
	}

	.night {
		position: absolute;
		inset: 0;
	}

	.star {
		position: absolute;
		width: 2px;
		height: 2px;
		border-radius: 50%;
		background: #f4f1e6;
		opacity: 0.8;
	}

	.day {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		background: linear-gradient(to top, var(--eval-day-bottom), var(--eval-day-top));
		transition: height 450ms var(--ease-out);
	}

	.sun {
		position: absolute;
		left: 50%;
		bottom: 6px;
		width: 8px;
		height: 8px;
		margin-left: -4px;
		border-radius: 50%;
		background: #f2b33d;
		box-shadow: 0 0 0 1px #a06c0e;
	}

	.value {
		position: absolute;
		left: 0;
		right: 0;
		top: 4px;
		font-size: 0.6875rem;
		font-weight: 600;
		text-align: center;
		color: #e6edf7;
	}

	.value.on-day {
		top: auto;
		bottom: 18px;
		color: #13243d;
	}

	.flipped .value {
		transform: rotate(180deg);
	}
</style>
