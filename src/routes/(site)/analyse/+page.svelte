<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { chessgroundDests, chessgroundMove } from 'chessops/compat';
	import { parseUci } from 'chessops/util';
	import type { Key, Piece } from 'chessground/types';
	import type { DrawShape } from 'chessground/draw';
	import Board, { type Promotion } from '#lib/board/Board.svelte';
	import BoardControls from '#lib/board/BoardControls.svelte';
	import EvalBar from '#lib/analysis/EvalBar.svelte';
	import EngineLines from '#lib/analysis/EngineLines.svelte';
	import MoveList from '#lib/analysis/MoveList.svelte';
	import Explorer from '#lib/analysis/Explorer.svelte';
	import SetupPanel from '#lib/analysis/SetupPanel.svelte';
	import { GameTree, TreeError, moveNumber, sanToWords } from '#lib/chess/tree.js';
	import { decodeShareHash, encodeShareHash } from '#lib/chess/share.js';
	import { engine, type SearchUpdate } from '#lib/engine/engine.svelte.js';
	import { describeScore, formatScore, winChance, type Score } from '#lib/engine/uci.js';
	import { db } from '#lib/db.js';

	const SESSION_KEY = 'analyse:session';

	const initial = GameTree.fromFen();
	let tree = $state.raw(initial);
	let version = $state(0);
	let currentId = $state(initial.root.id);
	let orientation = $state<'white' | 'black'>('white');
	let engineOn = $state(true);
	let multipv = $state(3);
	let search = $state<SearchUpdate | null>(null);
	let tab = $state<'moves' | 'explorer' | 'load'>('moves');
	let setupMode = $state(false);
	let setupPlacement = $state('');
	let spare = $state<Piece | 'trash' | null>(null);
	let pageVisible = $state(true);
	let restored = $state(false);

	const node = $derived.by(() => {
		void version;
		return tree.node(currentId) ?? tree.root;
	});
	const pos = $derived.by(() => {
		void version;
		return tree.position(node.id);
	});
	const fen = $derived(node.fen);
	const turn = $derived(pos.turn);
	const dests = $derived(chessgroundDests(pos));
	const lastMove = $derived.by(() => {
		const m = node.uci ? parseUci(node.uci) : undefined;
		return m ? (chessgroundMove(m) as Key[]) : undefined;
	});
	const gameOver = $derived.by(() => {
		if (pos.isCheckmate()) return `Checkmate. ${turn === 'white' ? 'Black' : 'White'} wins.`;
		if (pos.isStalemate()) return 'Stalemate. The game is a draw.';
		if (pos.isInsufficientMaterial()) return 'Neither side can checkmate. The game is a draw.';
		return null;
	});

	const fresh = $derived(search && search.fen === fen && search.lines.length ? search : null);
	const score = $derived.by((): Score | null => {
		if (gameOver?.startsWith('Checkmate')) return { mate: 0 };
		if (gameOver) return { cp: 0 };
		if (fresh) return fresh.lines[0].score;
		if (node.pgnEval)
			return node.pgnEval.mate !== undefined
				? { mate: node.pgnEval.mate }
				: { cp: node.pgnEval.cp ?? 0 };
		return null;
	});
	const whiteWin = $derived.by(() => {
		if (gameOver?.startsWith('Checkmate')) return turn === 'white' ? 0 : 100;
		return score ? winChance(score) : 50;
	});

	const shapes = $derived.by((): DrawShape[] => {
		if (!engineOn || !fresh || setupMode) return [];
		return fresh.lines.slice(0, 2).map((l, i) => ({
			orig: l.pv[0].slice(0, 2) as Key,
			dest: l.pv[0].slice(2, 4) as Key,
			brush: i === 0 ? 'blue' : 'paleBlue'
		}));
	});

	const announcement = $derived(
		node.san ? `${moveNumber(node)} ${sanToWords(node.san)}` : 'Starting position'
	);

	// The engine follows the position. A new search stops the old one.
	$effect(() => {
		const f = fen;
		const run = engineOn && !setupMode && !gameOver && pageVisible;
		const lines = multipv;
		if (!run) {
			engine.stop();
			return;
		}
		let alive = true;
		engine
			.search(f, { multipv: lines, depth: 24 }, (u) => {
				if (alive) search = u;
			})
			.catch(() => {});
		return () => {
			alive = false;
		};
	});

	// Save the board automatically so a reload brings it back.
	$effect(() => {
		void version;
		const id = currentId;
		if (!restored) return;
		const t = setTimeout(() => {
			const path = tree
				.path(id)
				.slice(1)
				.map((n) => n.uci!);
			db.kv
				.put({ key: SESSION_KEY, value: { pgn: tree.toPgn(), path }, updatedAt: Date.now() })
				.catch(() => {});
		}, 500);
		return () => clearTimeout(t);
	});

	function load(next: GameTree, path: string[] = []) {
		tree = next;
		let cur = next.root;
		for (const uci of path) {
			const child = cur.children.find((c) => c.uci === uci);
			if (!child) break;
			cur = child;
		}
		currentId = cur.id;
		version++;
		search = null;
		typed = '';
		typedError = null;
		engine.newGame();
	}

	async function restore() {
		try {
			const shared = await decodeShareHash(location.hash);
			if (shared) {
				load(GameTree.fromPgn(shared).tree);
				history.replaceState(history.state, '', location.pathname);
			} else {
				const saved = (await db.kv.get(SESSION_KEY))?.value as
					{ pgn: string; path: string[] } | undefined;
				if (saved?.pgn) load(GameTree.fromPgn(saved.pgn).tree, saved.path);
			}
		} catch {
			loadMessage = {
				ok: false,
				text: 'The shared or saved game could not be opened, so a new board was started.'
			};
			tab = 'load';
		}
		restored = true;
	}

	onMount(() => {
		const onVis = () => (pageVisible = document.visibilityState === 'visible');
		document.addEventListener('visibilitychange', onVis);
		restore();
		return () => document.removeEventListener('visibilitychange', onVis);
	});

	onDestroy(() => engine.stop());

	function goto(id: string) {
		currentId = id;
	}
	const prev = () => goto(tree.parent(currentId)?.id ?? currentId);
	const next = () => goto(node.children[0]?.id ?? currentId);
	const first = () => goto(tree.root.id);
	const last = () => goto(tree.mainline(node).at(-1)!.id);

	function play(uci: string): boolean {
		const before = node.children.length;
		const n = tree.play(currentId, uci);
		if (!n) return false;
		if (node.children.length !== before) version++;
		currentId = n.id;
		return true;
	}

	function playMany(ucis: string[]) {
		for (const u of ucis) if (!play(u)) break;
	}

	function onBoardMove(orig: Key, dest: Key, promotion?: Promotion) {
		if (!play(orig + dest + (promotion ?? ''))) version++;
	}

	function onKey(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		if (
			t.closest('input, textarea, select, [contenteditable]') ||
			e.altKey ||
			e.ctrlKey ||
			e.metaKey
		)
			return;
		const actions: Record<string, () => void> = {
			ArrowLeft: prev,
			ArrowRight: next,
			Home: first,
			End: last,
			ArrowUp: first,
			ArrowDown: last,
			f: () => (orientation = orientation === 'white' ? 'black' : 'white'),
			e: () => (engineOn = !engineOn)
		};
		const act = actions[e.key];
		if (setupMode || !act) return;
		e.preventDefault();
		act();
	}

	// Typed moves: the keyboard and screen-reader way to play.
	let typed = $state('');
	let typedError = $state<string | null>(null);
	function submitTyped(e: SubmitEvent) {
		e.preventDefault();
		if (!typed.trim()) return;
		const n = tree.playSan(currentId, typed);
		if (!n) {
			typedError = `${typed.trim()} is not a legal move here.`;
			return;
		}
		version++;
		currentId = n.id;
		typed = '';
		typedError = null;
	}

	// Moves tab actions
	let commentDraft = $state('');
	$effect(() => {
		commentDraft = node.comment ?? '';
	});
	function saveComment() {
		if ((node.comment ?? '') === commentDraft.trim()) return;
		tree.setComment(node.id, commentDraft);
		version++;
	}
	function deleteFromHere() {
		const back = tree.remove(node.id);
		if (back) {
			currentId = back.id;
			version++;
		}
	}
	function promote() {
		tree.promote(node.id);
		version++;
	}
	const onMainline = $derived.by(() => {
		void version;
		return tree.isOnMainline(node.id);
	});

	// Load and save tab
	let pasted = $state('');
	let loadMessage = $state<{ ok: boolean; text: string } | null>(null);
	let copied = $state<string | null>(null);
	const FEN_RE = /^\s*([pnbrqkPNBRQK1-8]+\/){7}[pnbrqkPNBRQK1-8]+(\s|$)/;

	function loadPasted() {
		const text = pasted.trim();
		if (!text) {
			loadMessage = { ok: false, text: 'Paste a PGN or a FEN first.' };
			return;
		}
		try {
			if (FEN_RE.test(text)) {
				load(GameTree.fromFen(text));
				loadMessage = { ok: true, text: 'Position loaded.' };
			} else {
				const { tree: t, skipped, games } = GameTree.fromPgn(text);
				load(t);
				const extra = [
					skipped
						? `${skipped} ${skipped === 1 ? 'move' : 'moves'} could not be read and were left out.`
						: '',
					games > 1 ? `The PGN had ${games} games; the first was loaded.` : ''
				].filter(Boolean);
				loadMessage = { ok: true, text: ['Game loaded.', ...extra].join(' ') };
			}
			pasted = '';
			tab = 'moves';
		} catch (e) {
			loadMessage = {
				ok: false,
				text: e instanceof TreeError ? e.message : 'That text could not be read as a PGN or FEN.'
			};
		}
	}

	function newGame() {
		load(GameTree.fromFen());
		loadMessage = null;
	}

	async function copy(what: 'pgn' | 'fen' | 'link') {
		try {
			let text = what === 'pgn' ? tree.toPgn() : what === 'fen' ? fen : '';
			if (what === 'link')
				text = `${location.origin}/analyse#${await encodeShareHash(tree.toPgn())}`;
			await navigator.clipboard.writeText(text);
			copied = what;
			setTimeout(() => (copied = copied === what ? null : copied), 2500);
		} catch {
			copied = 'failed';
		}
	}

	function downloadPgn() {
		const blob = new Blob([tree.toPgn()], { type: 'application/x-chess-pgn' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = `airchess-analysis-${new Date().toISOString().slice(0, 10)}.pgn`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
	}

	function startSetup() {
		setupPlacement = fen.split(' ')[0];
		spare = null;
		setupMode = true;
	}

	function finishSetup(t: GameTree) {
		setupMode = false;
		spare = null;
		load(t);
		tab = 'moves';
	}
</script>

<svelte:head>
	<title>Analysis board · AirChess</title>
	<meta
		name="description"
		content="Free chess analysis board with Stockfish running in your browser, an opening explorer and position set-up."
	/>
</svelte:head>

<svelte:window onkeydown={onKey} />

<h1 class="visually-hidden">Analysis board</h1>
<p class="visually-hidden" aria-live="polite">{announcement}</p>

<div class="analyse">
	<div class="board-area">
		<div class="bar">
			<EvalBar
				whiteWin={setupMode ? 50 : whiteWin}
				text={!setupMode && score ? formatScore(score) : ''}
				flipped={orientation === 'black'}
			/>
		</div>
		<div class="board">
			<Board
				fen={setupMode ? setupPlacement : fen}
				{orientation}
				turnColor={turn}
				{lastMove}
				check={pos.isCheck()}
				{dests}
				movableColor={gameOver ? undefined : turn}
				{shapes}
				setup={setupMode}
				{spare}
				label={setupMode
					? 'Board in set-up mode'
					: `Board, ${turn === 'white' ? 'White' : 'Black'} to move. ${score ? describeScore(score) : ''}`}
				onMove={onBoardMove}
				onSetupChange={(p) => (setupPlacement = p)}
			/>
		</div>
		{#if !setupMode}
			<div class="under-board">
				<BoardControls
					onFirst={first}
					onPrev={prev}
					onNext={next}
					onLast={last}
					onFlip={() => (orientation = orientation === 'white' ? 'black' : 'white')}
					canBack={node !== tree.root}
					canForward={node.children.length > 0}
				/>
				<form class="typed" onsubmit={submitTyped}>
					<label for="typed-move" class="visually-hidden">Type a move</label>
					<input
						id="typed-move"
						type="text"
						placeholder="Type a move, e.g. Nf3"
						autocomplete="off"
						spellcheck="false"
						bind:value={typed}
						aria-describedby={typedError ? 'typed-error' : undefined}
					/>
					<button class="btn btn-quiet" type="submit">Play</button>
				</form>
				{#if typedError}<p class="typed-error" id="typed-error" role="alert">{typedError}</p>{/if}
			</div>
		{/if}
	</div>

	<aside class="panel side" aria-label="Analysis tools">
		{#if setupMode}
			<SetupPanel
				bind:placement={setupPlacement}
				bind:spare
				onDone={finishSetup}
				onCancel={() => {
					setupMode = false;
					spare = null;
				}}
			/>
		{:else}
			<EngineLines
				{fen}
				update={search}
				bind:on={engineOn}
				bind:lines={multipv}
				{gameOver}
				onPlay={playMany}
			/>

			<div class="tabs" role="tablist" aria-label="Panels">
				<button
					role="tab"
					type="button"
					aria-selected={tab === 'moves'}
					aria-controls="tab-moves"
					onclick={() => (tab = 'moves')}
				>
					Moves
				</button>
				<button
					role="tab"
					type="button"
					aria-selected={tab === 'explorer'}
					aria-controls="tab-explorer"
					onclick={() => (tab = 'explorer')}
				>
					Explorer
				</button>
				<button
					role="tab"
					type="button"
					aria-selected={tab === 'load'}
					aria-controls="tab-load"
					onclick={() => (tab = 'load')}
				>
					Load and save
				</button>
			</div>

			{#if tab === 'moves'}
				<div class="tab-body" id="tab-moves" role="tabpanel">
					<div class="move-list">
						<MoveList
							{tree}
							{currentId}
							{version}
							onSelect={goto}
							emptyText="No moves yet. Make a move on the board, or load a game from the Load and save tab."
						/>
					</div>
					{#if node !== tree.root}
						<label class="comment">
							<span>Comment on {moveNumber(node)} {node.san}</span>
							<textarea
								rows="2"
								bind:value={commentDraft}
								onblur={saveComment}
								placeholder="Add a note to this move"></textarea>
						</label>
						<div class="row-actions">
							{#if !onMainline}
								<button class="btn btn-quiet" type="button" onclick={promote}>
									Make this the main line
								</button>
							{/if}
							<button class="btn btn-quiet" type="button" onclick={deleteFromHere}>
								Delete from here
							</button>
						</div>
					{/if}
				</div>
			{:else if tab === 'explorer'}
				<div class="tab-body" id="tab-explorer" role="tabpanel">
					<Explorer {fen} onPlay={(u) => play(u)} />
				</div>
			{:else}
				<div class="tab-body load" id="tab-load" role="tabpanel">
					<label class="paste">
						<span>Paste a PGN or FEN</span>
						<textarea
							rows="5"
							bind:value={pasted}
							spellcheck="false"
							placeholder={'[Event "…"]\n1. e4 e5 2. Nf3 …'}></textarea>
					</label>
					<div class="row-actions">
						<button class="btn btn-primary" type="button" onclick={loadPasted}>Load</button>
						<button class="btn btn-quiet" type="button" onclick={newGame}>New game</button>
						<button class="btn btn-quiet" type="button" onclick={startSetup}>
							Set up a position
						</button>
					</div>
					{#if loadMessage}
						<p
							class="message"
							class:error={!loadMessage.ok}
							role={loadMessage.ok ? 'status' : 'alert'}
						>
							{loadMessage.text}
						</p>
					{/if}

					<h2>Save or share</h2>
					<div class="row-actions">
						<button class="btn btn-quiet" type="button" onclick={downloadPgn}>Download PGN</button>
						<button class="btn btn-quiet" type="button" onclick={() => copy('pgn')}>
							{copied === 'pgn' ? 'Copied' : 'Copy PGN'}
						</button>
						<button class="btn btn-quiet" type="button" onclick={() => copy('fen')}>
							{copied === 'fen' ? 'Copied' : 'Copy FEN'}
						</button>
						<button class="btn btn-quiet" type="button" onclick={() => copy('link')}>
							{copied === 'link' ? 'Link copied' : 'Copy share link'}
						</button>
					</div>
					{#if copied === 'failed'}
						<p class="message error" role="alert">
							Copying is blocked in this browser. Use Download PGN instead.
						</p>
					{/if}
					<p class="hint">
						The share link carries the whole game inside it, so nothing is uploaded. This board is
						also saved on this device automatically.
					</p>
				</div>
			{/if}
		{/if}
	</aside>
</div>

<style>
	.analyse {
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
		gap: var(--space-2) var(--space-2);
		width: min(100%, calc(100dvh - var(--header-h) - 150px), 680px);
		min-width: 320px;
	}

	.bar {
		grid-row: 1;
	}

	.board {
		grid-row: 1;
		box-shadow: var(--shadow-float);
		border-radius: var(--radius-board);
	}

	.under-board {
		grid-column: 2;
		display: grid;
		gap: var(--space-2);
	}

	.typed {
		display: flex;
		gap: var(--space-2);
	}

	.typed input {
		flex: 1;
		min-width: 0;
	}

	.typed-error {
		font-size: var(--text-sm);
		padding: var(--space-1) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-1);
		box-shadow: inset 3px 0 0 var(--label-blunder);
	}

	.side {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
		align-content: start;
		max-height: calc(100dvh - var(--header-h) - 2 * var(--space-4));
		overflow: auto;
		position: sticky;
		top: calc(var(--header-h) + var(--space-4));
	}

	.tabs {
		display: flex;
		gap: var(--space-1);
		border-bottom: 1px solid var(--divider);
	}

	.tabs button {
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border: 0;
		background: none;
		color: var(--text-muted);
		font-weight: 500;
		cursor: pointer;
		border-bottom: 3px solid transparent;
		margin-bottom: -1px;
	}

	.tabs button[aria-selected='true'] {
		color: var(--text);
		border-bottom-color: var(--action);
	}

	.tab-body {
		display: grid;
		gap: var(--space-3);
	}

	.move-list {
		max-height: 300px;
		overflow: auto;
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.comment,
	.paste {
		display: grid;
		gap: var(--space-1);
		font-size: var(--text-sm);
		font-weight: 500;
	}

	textarea {
		width: 100%;
		resize: vertical;
		font-weight: 400;
	}

	.row-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	h2 {
		font-size: var(--text-md);
		margin-top: var(--space-2);
	}

	.message {
		font-size: var(--text-sm);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.message.error {
		box-shadow: inset 3px 0 0 var(--label-blunder);
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	@media (max-width: 900px) {
		.analyse {
			grid-template-columns: minmax(0, 1fr);
			padding: var(--space-2);
			gap: var(--space-3);
		}

		.board-area {
			width: 100%;
			min-width: 0;
			grid-template-columns: 12px minmax(0, 1fr);
			gap: var(--space-2) 6px;
			justify-self: center;
			max-width: 620px;
		}

		.side {
			position: static;
			max-height: none;
		}
	}
</style>
