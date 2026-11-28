<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { chessgroundMove } from 'chessops/compat';
	import { parseUci } from 'chessops/util';
	import type { Key } from 'chessground/types';
	import type { DrawShape } from 'chessground/draw';
	import Board from '#lib/board/Board.svelte';
	import BoardControls from '#lib/board/BoardControls.svelte';
	import EvalBar from '#lib/analysis/EvalBar.svelte';
	import HorizonGraph from '#lib/analysis/HorizonGraph.svelte';
	import MoveList from '#lib/analysis/MoveList.svelte';
	import LabelBadge from '#lib/review/LabelBadge.svelte';
	import LabelIcon from '#lib/review/LabelIcon.svelte';
	import ReviewSummary from '#lib/review/ReviewSummary.svelte';
	import RetryMistakes from '#lib/review/RetryMistakes.svelte';
	import { LABELS } from '#lib/review/labels.js';
	import { boardBadgeSvg } from '#lib/review/boardBadge.js';
	import { runReview, REVIEW_DEPTHS, type Progress } from '#lib/review/runner.js';
	import type { ReviewRecord } from '#lib/review/types.js';
	import { GameTree, moveNumber, sanToWords, type TreeNode } from '#lib/chess/tree.js';
	import { formatScore, winChance } from '#lib/engine/uci.js';
	import { db, type GameRecord } from '#lib/db.js';
	import { resultText } from '#lib/games.js';
	import { prefs } from '#lib/prefs.svelte.js';
	import { sky } from '#lib/sky/moments.svelte.js';
	import { playSound } from '#lib/sound/sound.js';
	import { engine } from '#lib/engine/engine.svelte.js';

	let game = $state<GameRecord | null>(null);
	let tree = $state.raw<GameTree | null>(null);
	let nodes = $state.raw<TreeNode[]>([]);
	let review = $state.raw<ReviewRecord | null>(null);
	let progress = $state<Progress | null>(null);
	let loadError = $state<string | null>(null);
	let reviewError = $state<string | null>(null);
	let ply = $state(0);
	let orientation = $state<'white' | 'black'>('white');
	let retrySide = $state<'white' | 'black' | null>(null);
	let choosingRetry = $state(false);
	let controller: AbortController | null = null;

	const id = $derived(page.params.id ?? '');
	const node = $derived(nodes[ply]);
	const move = $derived(review?.moves.find((m) => m.ply === ply) ?? null);
	const evalHere = $derived(review?.evals[ply] ?? null);
	const ownerSide = $derived.by((): 'white' | 'black' | null => {
		const o = game?.owner?.toLowerCase();
		if (!o || !game) return null;
		if (game.white.toLowerCase() === o) return 'white';
		if (game.black.toLowerCase() === o) return 'black';
		return null;
	});

	const graph = $derived.by(() => {
		let last = 50;
		return nodes.map((_, i) => {
			const e = review?.evals[i];
			if (e)
				last = winChance(
					e.score.cp !== undefined && Math.abs(e.score.cp) >= 10000
						? { mate: e.score.cp > 0 ? 1 : -1 }
						: e.score
				);
			return last;
		});
	});
	const marks = $derived(
		(review?.moves ?? [])
			.filter((m) => ['brilliant', 'great', 'miss', 'mistake', 'blunder'].includes(m.label))
			.map((m) => ({ ply: m.ply, label: m.label }))
	);

	const evalText = $derived.by(() => {
		if (!evalHere) return '';
		if (evalHere.score.cp !== undefined && Math.abs(evalHere.score.cp) >= 10000) return '#';
		return formatScore(evalHere.score);
	});

	const lastMove = $derived.by(() => {
		const m = node?.uci ? parseUci(node.uci) : undefined;
		return m ? (chessgroundMove(m) as Key[]) : undefined;
	});

	const shapes = $derived.by((): DrawShape[] => {
		const out: DrawShape[] = [];
		if (move && node?.uci) {
			const dest = (lastMove?.length === 2 ? lastMove[1] : node.uci.slice(2, 4)) as Key;
			out.push({ orig: dest, customSvg: { html: boardBadgeSvg(move.label) } });
			const before = review?.evals[ply - 1];
			const better = before?.pv[0];
			if (better && ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(move.label)) {
				out.push({
					orig: better.slice(0, 2) as Key,
					dest: better.slice(2, 4) as Key,
					brush: 'green'
				});
			}
		}
		return out;
	});

	const phaseText = $derived.by(() => {
		if (!progress || progress.phase === 'done') return null;
		if (progress.phase === 'book') return 'Checking the opening against master games…';
		const label = progress.phase === 'quick' ? 'First look' : 'Looking deeper';
		return `${label}: position ${progress.done} of ${progress.total}`;
	});

	async function load() {
		const g = await db.games.get(id);
		if (!g) {
			loadError =
				"This game isn't saved on this device. It may have been deleted, or saved in another browser.";
			return;
		}
		try {
			const t = GameTree.fromPgn(g.pgn).tree;
			game = g;
			tree = t;
			nodes = t.mainline();
		} catch {
			loadError = 'This game could not be read.';
			return;
		}
		const ownerIsBlack = g.owner && g.black.toLowerCase() === g.owner.toLowerCase();
		orientation = ownerIsBlack ? 'black' : 'white';
		// ?ply=23 opens the review at that half-move (used by Insights examples).
		const askedPly = Number(page.url.searchParams.get('ply'));
		if (Number.isInteger(askedPly) && askedPly > 0) ply = Math.min(askedPly, nodes.length - 1);
		review = (await db.reviews.get(id)) ?? null;
		const target = REVIEW_DEPTHS[prefs.reviewDepth];
		if (!review || !review.complete || review.targetDepth < target) start(target);
	}

	function start(target: number) {
		controller?.abort();
		controller = new AbortController();
		const signal = controller.signal;
		const wasEmpty = !review?.moves.length;
		reviewError = null;
		runReview(
			id,
			tree!,
			target,
			(r, p) => {
				review = r;
				progress = p;
			},
			signal
		)
			.then((final) => {
				if (final && wasEmpty) {
					sky.play('part');
					playSound('done');
				}
			})
			.catch((e) => {
				if (signal.aborted) return;
				reviewError =
					engine.status === 'error'
						? 'The engine could not start in this browser. Try reloading the page, or set Review depth to Quick in Settings.'
						: 'The review stopped because of an error. Reload the page to continue from where it stopped.';
				console.error(e);
			});
	}

	onMount(() => {
		load();
	});

	onDestroy(() => controller?.abort());

	// The sky reacts when the player arrives at a brilliant move or a blunder.
	let lastPlayed = -1;
	$effect(() => {
		const m = move;
		const p = ply;
		untrack(() => {
			if (p === lastPlayed || !m) return;
			lastPlayed = p;
			if (m.label === 'brilliant') {
				sky.play('brilliant');
				playSound('brilliant');
			} else if (m.label === 'great') {
				sky.play('great');
				playSound('star');
			} else if (m.label === 'blunder') sky.play('blunder');
		});
	});

	const go = (p: number) => (ply = Math.max(0, Math.min(nodes.length - 1, p)));

	function onKey(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		if (
			retrySide ||
			t.closest('input, textarea, select, [contenteditable], [role="slider"]') ||
			e.altKey ||
			e.ctrlKey ||
			e.metaKey
		)
			return;
		const map: Record<string, () => void> = {
			ArrowLeft: () => go(ply - 1),
			ArrowRight: () => go(ply + 1),
			Home: () => go(0),
			End: () => go(nodes.length - 1),
			f: () => (orientation = orientation === 'white' ? 'black' : 'white')
		};
		const act = map[e.key];
		if (!act) return;
		e.preventDefault();
		act();
	}

	async function analyseHere() {
		if (!tree) return;
		const path = nodes.slice(1, ply + 1).map((n) => n.uci!);
		await db.kv.put({
			key: 'analyse:session',
			value: { pgn: tree.toPgn(), path },
			updatedAt: Date.now()
		});
		await goto('/analyse');
	}

	function startRetry() {
		if (ownerSide) retrySide = ownerSide;
		else choosingRetry = true;
	}

	const announcement = $derived(
		node?.san
			? `${moveNumber(node)} ${sanToWords(node.san)}${move ? `, ${LABELS[move.label].name}` : ''}`
			: 'Starting position'
	);
	const plyFromNode = (id: string) => nodes.findIndex((n) => n.id === id);
</script>

<svelte:head>
	<title>{game ? `${game.white} vs ${game.black} · Review` : 'Game review'} · AirChess</title>
</svelte:head>

<svelte:window onkeydown={onKey} />

{#if loadError}
	<div class="panel message-box">
		<h1>Game not found</h1>
		<p>{loadError}</p>
		<a class="btn btn-primary" href="/review">Review another game</a>
	</div>
{:else if !game || !tree}
	<p class="loading">Loading the game…</p>
{:else if retrySide && review}
	<RetryMistakes {review} side={retrySide} onExit={() => (retrySide = null)} />
{:else}
	<h1 class="visually-hidden">Review of {game.white} vs {game.black}</h1>
	<p class="visually-hidden" aria-live="polite">{announcement}</p>

	<div class="review">
		<div class="board-area">
			<div class="bar">
				<EvalBar whiteWin={graph[ply] ?? 50} text={evalText} flipped={orientation === 'black'} />
			</div>
			<div class="board">
				<Board
					fen={node.fen}
					{orientation}
					turnColor={node.fen.split(' ')[1] === 'w' ? 'white' : 'black'}
					{lastMove}
					check={node.san?.includes('+') || node.san?.includes('#')}
					viewOnly={true}
					{shapes}
					label="Position after {node.san ? `${moveNumber(node)} ${node.san}` : 'the start'}"
				/>
			</div>
			<div class="under">
				<BoardControls
					onFirst={() => go(0)}
					onPrev={() => go(ply - 1)}
					onNext={() => go(ply + 1)}
					onLast={() => go(nodes.length - 1)}
					onFlip={() => (orientation = orientation === 'white' ? 'black' : 'white')}
					canBack={ply > 0}
					canForward={ply < nodes.length - 1}
				/>
				<HorizonGraph values={graph} bind:current={ply} {marks} label="Evaluation over the game" />
			</div>
		</div>

		<aside class="panel side" aria-label="Review">
			<header class="players">
				<p>
					<strong>{game.white}</strong>{game.whiteRating ? ` (${game.whiteRating})` : ''}
					<span class="vs">vs</span>
					<strong>{game.black}</strong>{game.blackRating ? ` (${game.blackRating})` : ''}
				</p>
				<p class="muted">{resultText(game)}{game.timeClass ? ` · ${game.timeClass}` : ''}</p>
			</header>

			{#if phaseText}
				<div class="progress" role="status">
					<p>{phaseText}</p>
					{#if progress && progress.total > 1}
						<progress max={progress.total} value={progress.done}></progress>
					{/if}
					<p class="muted small">Results fill in as Stockfish works. You can start reading now.</p>
				</div>
			{/if}
			{#if reviewError}
				<p class="error" role="alert">{reviewError}</p>
			{/if}

			<!-- The current move: what it was, its label and why. -->
			<section class="current" aria-label="This move">
				{#if ply === 0}
					<p class="muted">
						Starting position. Use the arrows, the graph or the move list to step through the game.
					</p>
				{:else if move}
					<div class="current-head" style:color="var(--label-{move.label})">
						<LabelIcon label={move.label} size={28} />
						<p>
							<span class="current-move">{moveNumber(node)} {node.san}</span>
							<span class="current-label">{LABELS[move.label].name}</span>
						</p>
					</div>
					<p>{move.explanation.text}</p>
					{#if move.explanation.line?.length}
						<p class="line">
							<span class="muted">Line:</span>
							{move.explanation.line.slice(0, 6).join(' ')}
						</p>
					{/if}
					{#if move.explanation.better && ['inaccuracy', 'mistake', 'miss', 'blunder', 'good', 'excellent'].includes(move.label)}
						<p class="line">
							<span class="muted">Better:</span>
							{move.explanation.betterLine?.slice(0, 6).join(' ') ?? move.explanation.better}
						</p>
					{/if}
				{:else}
					<p class="muted">{moveNumber(node)} {node.san}: waiting for the engine…</p>
				{/if}
				<button class="btn btn-quiet" type="button" onclick={analyseHere}>Analyse from here</button>
			</section>

			{#if review}
				{#if review.keyMoments.length}
					<section class="moments" aria-labelledby="moments-title">
						<h2 id="moments-title">Key moments</h2>
						<ul>
							{#each review.keyMoments as k (k)}
								{@const m = review.moves.find((x) => x.ply === k)}
								{#if m}
									<li>
										<button type="button" class:current={k === ply} onclick={() => go(k)}>
											<LabelBadge label={m.label} size={20} />
											<span>{moveNumber(nodes[k])} {m.san}</span>
											<span class="muted">{LABELS[m.label].name}</span>
										</button>
									</li>
								{/if}
							{/each}
						</ul>
						<button
							class="btn btn-primary"
							type="button"
							onclick={startRetry}
							disabled={!review.moves.length}
						>
							Retry mistakes
						</button>
						{#if choosingRetry}
							<div class="choose" role="group" aria-label="Whose mistakes?">
								<button
									class="btn btn-quiet"
									type="button"
									onclick={() => {
										retrySide = 'white';
										choosingRetry = false;
									}}
								>
									{game.white}'s mistakes
								</button>
								<button
									class="btn btn-quiet"
									type="button"
									onclick={() => {
										retrySide = 'black';
										choosingRetry = false;
									}}
								>
									{game.black}'s mistakes
								</button>
							</div>
						{/if}
					</section>
				{/if}

				<ReviewSummary {review} white={game.white} black={game.black} />
			{/if}

			<section class="moves-box" aria-label="Moves">
				<MoveList
					{tree}
					currentId={node.id}
					version={review?.moves.length ?? 0}
					onSelect={(nid) => {
						const p = plyFromNode(nid);
						if (p >= 0) go(p);
					}}
				>
					{#snippet badge(n)}
						{@const idx = n.ply - nodes[0].ply}
						{@const m =
							nodes[idx]?.id === n.id ? review?.moves.find((x) => x.ply === idx) : undefined}
						{#if m && m.label !== 'book' && m.label !== 'best' && m.label !== 'excellent' && m.label !== 'good' && m.label !== 'forced'}
							<LabelBadge label={m.label} size={16} />
						{/if}
					{/snippet}
				</MoveList>
			</section>
		</aside>
	</div>
{/if}

<style>
	.review {
		display: grid;
		grid-template-columns: minmax(0, auto) minmax(320px, 420px);
		gap: var(--space-5);
		justify-content: center;
		align-items: start;
		max-width: 1240px;
		margin: 0 auto;
		padding: var(--space-4);
	}

	.board-area {
		display: grid;
		grid-template-columns: 22px minmax(0, 1fr);
		gap: var(--space-2);
		width: min(100%, calc(100dvh - var(--header-h) - 230px), 660px);
		min-width: 320px;
	}

	.board {
		box-shadow: var(--shadow-float);
		border-radius: var(--radius-board);
	}

	.under {
		grid-column: 2;
		display: grid;
		gap: var(--space-2);
	}

	.side {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-4);
		align-content: start;
		max-height: calc(100dvh - var(--header-h) - 2 * var(--space-4));
		overflow: auto;
		position: sticky;
		top: calc(var(--header-h) + var(--space-4));
	}

	.players p:first-child {
		overflow-wrap: anywhere;
	}

	.vs {
		color: var(--text-muted);
		margin: 0 4px;
	}

	.muted {
		color: var(--text-muted);
	}

	.small {
		font-size: var(--text-xs);
	}

	.progress {
		display: grid;
		gap: var(--space-1);
		font-size: var(--text-sm);
	}

	progress {
		width: 100%;
		height: 8px;
		accent-color: var(--action);
	}

	.error {
		font-size: var(--text-sm);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		box-shadow: inset 3px 0 0 var(--label-blunder);
	}

	.current {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.current .btn {
		justify-self: start;
	}

	.current-head {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.current-head p {
		display: grid;
		color: var(--text);
	}

	.current-move {
		font-weight: 600;
		font-size: var(--text-lg);
	}

	.current-label {
		font-size: var(--text-sm);
		color: var(--text-muted);
	}

	.line {
		font-size: var(--text-sm);
	}

	h2 {
		font-size: var(--text-md);
	}

	.moments {
		display: grid;
		gap: var(--space-2);
	}

	.moments ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}

	.moments li button {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: 40px;
		padding: 0 var(--space-2);
		border: 0;
		border-radius: 4px;
		background: none;
		color: var(--text);
		font-weight: 500;
		text-align: left;
		cursor: pointer;
	}

	.moments li button:hover,
	.moments li button.current {
		background: var(--surface-hover);
	}

	.moments .btn {
		justify-self: start;
	}

	.choose {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.moves-box {
		max-height: 280px;
		overflow: auto;
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.message-box {
		max-width: 32rem;
		margin: var(--space-8) auto 0;
		padding: var(--space-6) var(--space-5);
		display: grid;
		gap: var(--space-3);
		justify-items: start;
	}

	.loading {
		text-align: center;
		padding: var(--space-8) var(--space-4);
	}

	@media (max-width: 900px) {
		.review {
			grid-template-columns: minmax(0, 1fr);
			padding: var(--space-2);
			gap: var(--space-3);
		}

		.board-area {
			width: 100%;
			min-width: 0;
			grid-template-columns: 12px minmax(0, 1fr);
			gap: var(--space-2) 6px;
			max-width: 620px;
			justify-self: center;
		}

		.side {
			position: static;
			max-height: none;
		}
	}
</style>
