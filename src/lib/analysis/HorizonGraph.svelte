<script lang="ts">
	import LabelBadge from '#lib/review/LabelBadge.svelte';
	import type { MoveLabel } from '#lib/review/labels.js';

	/**
	 * The evaluation graph drawn as a horizon. Below the line is day (White's share),
	 * above it is night (Black's share). values[i] is White's win chance after ply i.
	 */
	let {
		values,
		current = $bindable(0),
		marks = [],
		label = 'Evaluation over the game'
	}: {
		values: number[];
		current?: number;
		marks?: { ply: number; label: MoveLabel }[];
		label?: string;
	} = $props();

	const W = 1000;
	const H = 100;
	const last = $derived(Math.max(1, values.length - 1));
	const x = (i: number) => (i / last) * W;
	const y = (v: number) => H - (Math.max(0, Math.min(100, v)) / 100) * H;

	const line = $derived(
		values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')
	);
	const dayArea = $derived(`${line}L${W} ${H}L0 ${H}Z`);

	let el: HTMLDivElement;

	function pick(e: PointerEvent) {
		const r = el.getBoundingClientRect();
		const t = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
		current = Math.round(t * last);
	}

	function key(e: KeyboardEvent) {
		const step: Record<string, number> = {
			ArrowLeft: -1,
			ArrowRight: 1,
			ArrowDown: -1,
			ArrowUp: 1
		};
		if (e.key in step) current = Math.max(0, Math.min(last, current + step[e.key]));
		else if (e.key === 'Home') current = 0;
		else if (e.key === 'End') current = last;
		else return;
		e.preventDefault();
	}
</script>

<div
	class="graph"
	bind:this={el}
	role="slider"
	tabindex="0"
	aria-label={label}
	aria-valuemin={0}
	aria-valuemax={last}
	aria-valuenow={current}
	aria-valuetext="Move {Math.ceil(current / 2)}, White win chance {Math.round(
		values[current] ?? 50
	)} percent"
	onpointerdown={pick}
	onkeydown={key}
>
	<svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true">
		<defs>
			<linearGradient id="hz-night" x1="0" y1="0" x2="0" y2="1">
				<stop offset="0" stop-color="var(--eval-night-top)" />
				<stop offset="1" stop-color="var(--eval-night-bottom)" />
			</linearGradient>
			<linearGradient id="hz-day" x1="0" y1="1" x2="0" y2="0">
				<stop offset="0" stop-color="var(--eval-day-bottom)" />
				<stop offset="1" stop-color="var(--eval-day-top)" />
			</linearGradient>
		</defs>
		<rect width={W} height={H} fill="url(#hz-night)" />
		{#each [[90, 12], [230, 30], [410, 9], [560, 24], [720, 14], [880, 33], [960, 8]] as [sx, sy] (sx)}
			<circle
				cx={sx}
				cy={sy}
				r="1.6"
				fill="#f4f1e6"
				opacity="0.7"
				vector-effect="non-scaling-stroke"
			/>
		{/each}
		<path d={dayArea} fill="url(#hz-day)" />
		<line x1="0" y1={H / 2} x2={W} y2={H / 2} class="mid" vector-effect="non-scaling-stroke" />
		<path d={line} class="horizon" vector-effect="non-scaling-stroke" />
		<line
			x1={x(current)}
			y1="0"
			x2={x(current)}
			y2={H}
			class="cursor"
			vector-effect="non-scaling-stroke"
		/>
	</svg>
	{#each marks as m (m.ply)}
		<span
			class="mark"
			style:left="{(m.ply / last) * 100}%"
			style:top="{100 - Math.max(8, Math.min(92, values[m.ply] ?? 50))}%"
		>
			<LabelBadge label={m.label} size={16} />
		</span>
	{/each}
</div>

<style>
	.graph {
		position: relative;
		height: 96px;
		border-radius: var(--radius-control);
		box-shadow: inset 0 0 0 1px var(--control-border);
		cursor: pointer;
		touch-action: pan-y;
	}

	svg {
		width: 100%;
		height: 100%;
		border-radius: var(--radius-control);
	}

	.mid {
		stroke: rgb(127 145 170 / 0.55);
		stroke-width: 1;
		stroke-dasharray: 4 4;
	}

	.horizon {
		fill: none;
		stroke: #f2b33d;
		stroke-width: 2;
		stroke-linejoin: round;
	}

	.cursor {
		stroke: var(--focus);
		stroke-width: 2;
	}

	.mark {
		position: absolute;
		translate: -50% -50%;
		pointer-events: none;
	}
</style>
