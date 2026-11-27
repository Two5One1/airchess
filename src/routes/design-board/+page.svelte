<script lang="ts">
	import { appearance, type SkyPref, type ThemePref } from '#lib/appearance.svelte.js';
	import { sky, type Moment } from '#lib/sky/moments.svelte.js';
	import LogoConcepts from '#lib/brand/LogoConcepts.svelte';
	import StaticBoard from '#lib/board/StaticBoard.svelte';
	import EvalBar from '#lib/analysis/EvalBar.svelte';
	import HorizonGraph from '#lib/analysis/HorizonGraph.svelte';
	import LabelBadge from '#lib/review/LabelBadge.svelte';
	import LabelIcon from '#lib/review/LabelIcon.svelte';
	import { LABELS, LABEL_ORDER } from '#lib/review/labels.js';
	import BotPortrait from '#lib/play/BotPortrait.svelte';
	import { BOTS } from '#lib/play/bots.js';
	import { contrastRatio } from '#lib/a11y/contrast.js';

	const ITALIAN = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
	const PIECE_ROW = ['K', 'Q', 'R', 'B', 'N', 'P'];

	// Sample curve for showing the horizon graph. It is not a real game.
	const SAMPLE = [
		50, 52, 51, 53, 52, 55, 54, 56, 53, 55, 57, 60, 58, 62, 61, 47, 49, 46, 48, 52, 55, 58, 63, 61,
		66, 70, 68, 72, 41, 44, 39, 43, 40, 38, 45, 52, 58, 64, 71, 78, 84, 88, 91, 94, 97
	];
	let ply = $state(28);
	const evalText = $derived.by(() => {
		const p = Math.max(1, Math.min(99, SAMPLE[ply])) / 100;
		const pawns = Math.log(p / (1 - p)) / 0.8477;
		return (pawns >= 0 ? '+' : '') + pawns.toFixed(1);
	});

	const THEMES: { id: ThemePref; name: string }[] = [
		{ id: 'device', name: 'Follow device' },
		{ id: 'day', name: 'Day' },
		{ id: 'night', name: 'Night' },
		{ id: 'clock', name: 'Follow the clock' }
	];
	const SKY: { id: SkyPref; name: string }[] = [
		{ id: 'full', name: 'Full' },
		{ id: 'calm', name: 'Calm' },
		{ id: 'off', name: 'Off' }
	];
	const MOMENTS: { id: Moment; name: string }[] = [
		{ id: 'brilliant', name: 'Brilliant move' },
		{ id: 'great', name: 'Great move' },
		{ id: 'blunder', name: 'Blunder' },
		{ id: 'clear', name: 'You won' }
	];

	const PAIRS = [
		{ name: 'Text on panel', fg: '--text', bg: '--surface-1' },
		{ name: 'Muted text on panel', fg: '--text-muted', bg: '--surface-1' },
		{ name: 'Muted text on second panel', fg: '--text-muted', bg: '--surface-2' },
		{ name: 'Button text', fg: '--action-text', bg: '--action' },
		{ name: 'Link on panel', fg: '--link', bg: '--surface-1' },
		{ name: 'Text on accent', fg: '--accent-text', bg: '--accent' },
		{ name: 'Text on the sky', fg: '--text', bg: '--sky-top' },
		{ name: 'Input border on panel', fg: '--control-border', bg: '--surface-1', ui: true }
	];

	let swatches = $state<{ name: string; fg: string; bg: string; ratio: number; ui?: boolean }[]>(
		[]
	);
	$effect(() => {
		void appearance.theme;
		requestAnimationFrame(() => {
			const cs = getComputedStyle(document.documentElement);
			swatches = PAIRS.map((p) => {
				const fg = cs.getPropertyValue(p.fg).trim();
				const bg = cs.getPropertyValue(p.bg).trim();
				return { ...p, fg, bg, ratio: contrastRatio(fg, bg) };
			});
		});
	});
</script>

<svelte:head>
	<title>Design board · AirChess</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<header class="top">
	<a class="home" href="/">AirChess</a>
	<span class="tag">Design board, Phase 0</span>
	<button class="btn btn-quiet switch" type="button" onclick={() => appearance.toggle()}>
		Switch to {appearance.theme === 'day' ? 'Night' : 'Day'}
	</button>
</header>

<main>
	<section class="intro">
		<h1>Proposals for your approval</h1>
		<p>
			Nothing on this page is used on the live site until you approve it. Tell me in the chat which
			logo you prefer, and anything you want changed. Switch between Day and Night to see both.
		</p>
	</section>

	<section class="panel block">
		<h2>1. Logo concepts</h2>
		<div class="logos">
			<figure>
				<div class="logo-stage"><LogoConcepts concept={1} /></div>
				<figcaption><strong>Cloud mane.</strong> The knight's mane is a row of clouds.</figcaption>
			</figure>
			<figure>
				<div class="logo-stage"><LogoConcepts concept={2} /></div>
				<figcaption>
					<strong>Contrail.</strong> A knight's L-shaped move drawn as a vapour trail, ending at the sun.
				</figcaption>
			</figure>
			<figure>
				<div class="logo-stage"><LogoConcepts concept={3} /></div>
				<figcaption>
					<strong>Wordmark.</strong> The dot on the i is the sun by Day and the moon by Night.
				</figcaption>
			</figure>
		</div>
	</section>

	<section class="panel block pieces">
		<div class="pieces-text">
			<h2>2. The AirChess piece set</h2>
			<p>
				Soft, rounded shapes with clear outlines. White pieces are cloud white with a navy edge, and
				Black pieces are night navy. The knight's mane is drawn as clouds, to match logo concept 1.
			</p>
			<div class="piece-row" aria-label="All twelve pieces">
				{#each ['w', 'b'] as c (c)}
					<div class="piece-line">
						{#each PIECE_ROW as p (p)}
							<img src="/pieces/airchess/{c}{p}.svg" alt="{c === 'w' ? 'White' : 'Black'} {p}" />
						{/each}
					</div>
				{/each}
			</div>
		</div>
		<div class="board-wrap">
			<StaticBoard fen={ITALIAN} label="Italian Game position shown with the AirChess pieces" />
		</div>
	</section>

	<section class="panel block">
		<h2>3. Colours in the {appearance.theme === 'day' ? 'Day' : 'Night'} theme</h2>
		<p class="muted">
			Ratios are measured live from the page. Text needs at least 4.5 to 1; borders and icons need 3
			to 1.
		</p>
		<ul class="swatches">
			{#each swatches as s (s.name)}
				{@const pass = s.ratio >= (s.ui ? 3 : 4.5)}
				<li>
					<span class="chip" style:background={s.bg} style:color={s.fg}>
						{#if s.ui}<span class="ui-sample" style:border-color={s.fg}></span>{:else}Aa{/if}
					</span>
					<span class="sw-name">{s.name}</span>
					<span class="num sw-ratio">{s.ratio.toFixed(2)} : 1</span>
					<span class="sw-verdict" class:fail={!pass}>{pass ? 'Passes' : 'Fails'}</span>
				</li>
			{/each}
		</ul>
	</section>

	<section class="split">
		<div class="panel block">
			<h2>4. Lettering: Rubik</h2>
			<p class="type-hero">See where your game turned.</p>
			<p>
				Slightly rounded corners give a soft feel without looking bubbly. Numbers line up in columns
				so move lists and evaluations are easy to scan.
			</p>
			<ol class="moves num" aria-label="Sample move list">
				<li><span>11.</span><span>Nf3</span><span>Bb4</span><span>+0.84</span></li>
				<li><span>12.</span><span>Bd3</span><span>O-O</span><span>+0.71</span></li>
				<li><span>13.</span><span>Qe2</span><span>Re8</span><span>−1.20</span></li>
			</ol>
		</div>
		<div class="panel block">
			<h2>5. The living sky</h2>
			<p class="muted">Play a moment and watch the sky behind this page.</p>
			<div class="buttons">
				{#each MOMENTS as m (m.id)}
					<button class="btn btn-quiet" type="button" onclick={() => sky.play(m.id)}>
						{m.name}
					</button>
				{/each}
			</div>
			{#if appearance.skyPref !== 'full'}
				<p class="note">Moments only play when Sky animation is set to Full.</p>
			{/if}
			<fieldset>
				<legend>Sky animation</legend>
				{#each SKY as s (s.id)}
					<label class="radio">
						<input
							type="radio"
							name="sky"
							value={s.id}
							checked={appearance.skyPref === s.id}
							onchange={() => appearance.setSky(s.id)}
						/>
						{s.name}
					</label>
				{/each}
			</fieldset>
			<fieldset>
				<legend>Theme</legend>
				{#each THEMES as t (t.id)}
					<label class="radio">
						<input
							type="radio"
							name="theme"
							value={t.id}
							checked={appearance.themePref === t.id}
							onchange={() => appearance.setTheme(t.id)}
						/>
						{t.name}
					</label>
				{/each}
			</fieldset>
		</div>
	</section>

	<section class="panel block">
		<h2>6. Day against night</h2>
		<p class="muted">
			The evaluation bar and the graph are both a sky: White's share is day, Black's share is night.
			Sample data, not a real game. Drag along the graph, or focus it and use the arrow keys.
		</p>
		<div class="eval-demo">
			<div class="bar-wrap"><EvalBar whiteWin={SAMPLE[ply]} text={evalText} /></div>
			<div class="graph-wrap">
				<HorizonGraph
					values={SAMPLE}
					bind:current={ply}
					marks={[
						{ ply: 15, label: 'mistake' },
						{ ply: 28, label: 'blunder' },
						{ ply: 35, label: 'brilliant' }
					]}
					label="Sample evaluation graph"
				/>
				<p class="num ply">Move {Math.ceil(ply / 2) || 1}, evaluation {evalText}</p>
			</div>
		</div>
	</section>

	<section class="panel block">
		<h2>7. Move labels as weather</h2>
		<p class="muted">Good moves are clear skies; the worse the move, the worse the weather.</p>
		<ul class="labels">
			{#each LABEL_ORDER as l (l)}
				<li>
					<LabelBadge label={l} size={28} />
					<span class="label-icon" style:color="var(--label-{l})"><LabelIcon label={l} /></span>
					<span class="label-name">{LABELS[l].name}</span>
					<span class="label-weather muted">{LABELS[l].weather}</span>
				</li>
			{/each}
		</ul>
	</section>

	<section class="panel block">
		<h2>8. Computer opponents</h2>
		<p class="muted">
			Weather portraits without faces: the sky darkens as the bots get stronger. Ratings are
			AirChess's own rough scale.
		</p>
		<ul class="bots">
			{#each BOTS as b (b.id)}
				<li>
					<BotPortrait bot={b.id} size={56} />
					<div>
						<p class="bot-name">
							{b.name}
							<span class="num muted">{b.rating ? `about ${b.rating}` : 'full strength'}</span>
						</p>
						<p class="muted bot-style">{b.style}</p>
					</div>
				</li>
			{/each}
		</ul>
	</section>
</main>

<style>
	.top {
		position: sticky;
		top: 0;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--header-h);
		padding: var(--space-2) var(--space-5);
		background: color-mix(in srgb, var(--surface-1) 78%, transparent);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		border-bottom: 1px solid var(--divider);
	}

	.home {
		font-weight: 600;
		font-size: var(--text-lg);
		color: var(--text);
		text-decoration: none;
	}

	.tag {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.switch {
		margin-left: auto;
	}

	main {
		max-width: 1120px;
		margin: 0 auto;
		padding: var(--space-6) var(--space-4) var(--space-8);
		display: grid;
		gap: var(--space-5);
	}

	.intro {
		padding: var(--space-5) 0 var(--space-3);
		display: grid;
		gap: var(--space-3);
		max-width: 44rem;
	}

	.intro h1 {
		font-size: var(--text-2xl);
	}

	.block {
		padding: var(--space-5);
		display: grid;
		gap: var(--space-4);
		align-content: start;
	}

	h2 {
		font-size: var(--text-xl);
	}

	.muted {
		color: var(--text-muted);
	}

	.logos {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
		gap: var(--space-4);
	}

	figure {
		margin: 0;
		display: grid;
		gap: var(--space-3);
	}

	.logo-stage {
		display: grid;
		place-items: center;
		min-height: 140px;
		border-radius: var(--radius-control);
		background: linear-gradient(to bottom, var(--sky-top), var(--sky-horizon));
	}

	figcaption {
		color: var(--text-muted);
	}

	figcaption strong {
		color: var(--text);
	}

	.pieces {
		grid-template-columns: minmax(0, 1fr) minmax(0, 420px);
		align-items: center;
	}

	.pieces-text {
		display: grid;
		gap: var(--space-4);
	}

	.piece-row {
		display: grid;
		width: fit-content;
		max-width: 100%;
		overflow: hidden;
		border-radius: var(--radius-board);
	}

	/* Pieces are shown on real board squares, which is how they are seen in play. */
	.piece-line {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 64px));
	}

	.piece-line img {
		background: var(--board-light);
	}

	.piece-line:first-child img:nth-child(even),
	.piece-line:last-child img:nth-child(odd) {
		background: var(--board-dark);
	}

	.board-wrap {
		width: 100%;
	}

	.swatches {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-2);
	}

	.swatches li {
		display: grid;
		grid-template-columns: 56px minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) 0;
		border-bottom: 1px solid var(--divider);
	}

	.chip {
		display: grid;
		place-items: center;
		height: 40px;
		border-radius: var(--radius-control);
		font-weight: 600;
		box-shadow: inset 0 0 0 1px var(--divider);
	}

	.ui-sample {
		width: 28px;
		height: 18px;
		border: 2px solid;
		border-radius: 4px;
	}

	.sw-ratio {
		color: var(--text-muted);
	}

	.sw-verdict {
		font-weight: 500;
	}

	.sw-verdict.fail {
		color: var(--label-blunder);
	}

	.split {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
		gap: var(--space-5);
	}

	.type-hero {
		font-size: var(--text-2xl);
		font-weight: 600;
		line-height: 1.15;
	}

	.moves {
		list-style: none;
		margin: 0;
		padding: var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.moves li {
		display: grid;
		grid-template-columns: 2.5rem 4rem 4rem auto;
		padding: var(--space-1) 0;
	}

	.moves li span:last-child {
		text-align: right;
		color: var(--text-muted);
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.note {
		font-size: var(--text-sm);
		color: var(--text-muted);
	}

	fieldset {
		margin: 0;
		padding: var(--space-3) 0 0;
		border: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-4);
	}

	legend {
		font-weight: 500;
		padding: 0;
		margin-bottom: var(--space-1);
	}

	.radio {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap);
		cursor: pointer;
	}

	.radio input {
		width: 20px;
		height: 20px;
		accent-color: var(--action);
	}

	.eval-demo {
		display: grid;
		grid-template-columns: 28px minmax(0, 1fr);
		gap: var(--space-4);
		align-items: stretch;
	}

	.bar-wrap {
		height: 220px;
	}

	.graph-wrap {
		display: grid;
		gap: var(--space-2);
		align-content: center;
	}

	.ply {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.labels {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: var(--space-2) var(--space-5);
	}

	.labels li {
		display: grid;
		grid-template-columns: 28px 24px auto;
		grid-template-rows: auto auto;
		column-gap: var(--space-3);
		align-items: center;
		padding: var(--space-2) 0;
	}

	.labels li :global(.badge) {
		grid-row: span 2;
	}

	.label-icon {
		grid-row: span 2;
		display: grid;
	}

	.label-name {
		font-weight: 500;
	}

	.label-weather {
		font-size: var(--text-sm);
		grid-column: 3;
	}

	.bots {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
		gap: var(--space-4);
	}

	.bots li {
		display: grid;
		grid-template-columns: 56px minmax(0, 1fr);
		gap: var(--space-3);
		align-items: center;
	}

	.bot-name {
		font-weight: 500;
		display: flex;
		gap: var(--space-2);
		align-items: baseline;
		flex-wrap: wrap;
	}

	.bot-name span {
		font-weight: 400;
		font-size: var(--text-sm);
	}

	.bot-style {
		font-size: var(--text-sm);
	}

	@media (max-width: 760px) {
		.pieces {
			grid-template-columns: minmax(0, 1fr);
		}

		.tag {
			display: none;
		}

		.block {
			padding: var(--space-4);
		}

		.swatches li {
			grid-template-columns: 48px minmax(0, 1fr) auto;
		}

		.sw-ratio {
			display: none;
		}
	}
</style>
