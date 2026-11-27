<script lang="ts">
	/**
	 * Accuracy game by game, oldest to newest. One series, so the title names it and there is
	 * no legend. Hover, tap or use the arrow keys for a game's details; a table view is below.
	 */
	type Point = { acc: number; date: string; opponent: string; result: string };
	let { points, title }: { points: Point[]; title: string } = $props();

	const H = 200;
	const PAD = { top: 12, right: 12, bottom: 24, left: 34 };
	let width = $state(600);
	let active = $state<number | null>(null);

	const innerW = $derived(Math.max(10, width - PAD.left - PAD.right));
	const innerH = H - PAD.top - PAD.bottom;
	const x = (i: number) =>
		PAD.left + (points.length <= 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
	const y = (acc: number) => PAD.top + (1 - acc / 100) * innerH;
	const path = $derived(
		points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.acc).toFixed(1)}`).join('')
	);
	const average = $derived(
		points.length ? points.reduce((s, p) => s + p.acc, 0) / points.length : 0
	);

	function nearest(clientX: number, el: Element) {
		const r = el.getBoundingClientRect();
		const t = (clientX - r.left - PAD.left) / innerW;
		active = Math.max(0, Math.min(points.length - 1, Math.round(t * (points.length - 1))));
	}

	function key(e: KeyboardEvent) {
		if (!points.length) return;
		const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };
		if (e.key in step) {
			active = Math.max(
				0,
				Math.min(points.length - 1, (active ?? points.length - 1) + step[e.key])
			);
			e.preventDefault();
		} else if (e.key === 'Escape') active = null;
	}
</script>

<figure class="chart">
	<figcaption>
		<span class="title">{title}</span>
		<span class="sub">
			Average <span class="num">{average.toFixed(1)}%</span> over
			<span class="num">{points.length}</span> games, oldest on the left
		</span>
	</figcaption>
	<div class="plot" bind:clientWidth={width}>
		<svg
			{width}
			height={H}
			role="slider"
			tabindex="0"
			aria-label="{title}. Average {average.toFixed(
				1
			)} percent over {points.length} games. Use the arrow keys to read each game."
			aria-valuemin={1}
			aria-valuemax={points.length}
			aria-valuenow={(active ?? points.length - 1) + 1}
			aria-valuetext={points[active ?? points.length - 1]
				? `Game ${(active ?? points.length - 1) + 1}: ${points[active ?? points.length - 1].acc.toFixed(1)} percent, ${points[active ?? points.length - 1].result} against ${points[active ?? points.length - 1].opponent}`
				: ''}
			onpointermove={(e) => nearest(e.clientX, e.currentTarget)}
			onpointerdown={(e) => nearest(e.clientX, e.currentTarget)}
			onpointerleave={() => (active = null)}
			onkeydown={key}
			onblur={() => (active = null)}
		>
			{#each [25, 50, 75, 100] as g (g)}
				<line x1={PAD.left} x2={PAD.left + innerW} y1={y(g)} y2={y(g)} class="grid" />
				<text x={PAD.left - 6} y={y(g)} class="tick" text-anchor="end" dominant-baseline="middle">
					{g}
				</text>
			{/each}
			<line x1={PAD.left} x2={PAD.left + innerW} y1={y(0)} y2={y(0)} class="axis" />
			<path d={path} class="line" />
			{#if active !== null && points[active]}
				<line x1={x(active)} x2={x(active)} y1={PAD.top} y2={y(0)} class="cross" />
				<circle cx={x(active)} cy={y(points[active].acc)} r="5" class="dot" />
			{/if}
		</svg>
		{#if active !== null && points[active]}
			{@const p = points[active]}
			<div class="tip" style:left="{Math.min(Math.max(x(active), 90), width - 90)}px" role="status">
				<strong class="num">{p.acc.toFixed(1)}%</strong>
				<span>{p.result} vs {p.opponent}</span>
				<span class="muted">{p.date}</span>
			</div>
		{/if}
	</div>
	<details>
		<summary>Show as a table</summary>
		<table>
			<thead>
				<tr>
					<th scope="col">Date</th><th scope="col">Opponent</th><th scope="col">Result</th><th
						scope="col"
						class="r"
					>
						Accuracy
					</th>
				</tr>
			</thead>
			<tbody>
				{#each [...points].reverse() as p, i (i)}
					<tr>
						<td>{p.date}</td><td>{p.opponent}</td><td>{p.result}</td><td class="r num">
							{p.acc.toFixed(1)}%
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</details>
</figure>

<style>
	.chart {
		margin: 0;
		display: grid;
		gap: var(--space-2);
	}

	figcaption {
		display: grid;
	}

	.title {
		font-weight: 600;
	}

	.sub,
	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.plot {
		position: relative;
		width: 100%;
	}

	svg {
		display: block;
		touch-action: pan-y;
		cursor: crosshair;
	}

	svg:focus-visible {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.grid {
		stroke: var(--divider);
		stroke-width: 1;
	}

	.axis {
		stroke: var(--control-border);
		stroke-width: 1;
	}

	.tick {
		fill: var(--text-muted);
		font-size: 11px;
		font-family: var(--font-ui);
	}

	.line {
		fill: none;
		stroke: var(--series-1);
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}

	.cross {
		stroke: var(--text-muted);
		stroke-width: 1;
		stroke-dasharray: 3 3;
	}

	.dot {
		fill: var(--series-1);
		stroke: var(--surface-1);
		stroke-width: 2;
	}

	.tip {
		position: absolute;
		top: 0;
		translate: -50% 0;
		display: grid;
		gap: 2px;
		min-width: 150px;
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-1);
		box-shadow: var(--shadow-float);
		font-size: var(--text-sm);
		pointer-events: none;
	}

	details summary {
		cursor: pointer;
		color: var(--link);
		font-size: var(--text-sm);
		min-height: 32px;
		display: flex;
		align-items: center;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
		margin-top: var(--space-2);
	}

	th {
		text-align: left;
		color: var(--text-muted);
		font-weight: 500;
	}

	td,
	th {
		padding: 3px var(--space-2) 3px 0;
		border-top: 1px solid var(--divider);
	}

	.r {
		text-align: right;
	}
</style>
