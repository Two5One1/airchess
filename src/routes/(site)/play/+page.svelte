<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { chessgroundDests, chessgroundMove } from 'chessops/compat';
	import { parseUci } from 'chessops/util';
	import type { Key } from 'chessground/types';
	import type { DrawShape } from 'chessground/draw';
	import Board, { type Promotion } from '#lib/board/Board.svelte';
	import MoveList from '#lib/analysis/MoveList.svelte';
	import BotPortrait from '#lib/play/BotPortrait.svelte';
	import { BOTS, paramsForRating, type Bot, type BotId, type BotParams } from '#lib/play/bots.js';
	import { chooseMove, scoreForMover } from '#lib/play/choose.js';
	import { gameEnd, type GameEnd } from '#lib/play/rules.js';
	import { GameTree, moveNumber, sanToWords, type TreeNode } from '#lib/chess/tree.js';
	import { positionFromFen } from '#lib/chess/material.js';
	import { engine } from '#lib/engine/engine.svelte.js';
	import { savePgnGame } from '#lib/games.js';
	import { db } from '#lib/db.js';
	import { sky } from '#lib/sky/moments.svelte.js';
	import { playSound } from '#lib/sound/sound.js';

	type Colour = 'white' | 'black';
	type TimeControl = { id: string; name: string; base: number; inc: number };
	const TIMES: TimeControl[] = [
		{ id: 'none', name: 'No clock', base: 0, inc: 0 },
		{ id: '5+3', name: '5 min + 3 s', base: 300, inc: 3 },
		{ id: '10+0', name: '10 min', base: 600, inc: 0 },
		{ id: '15+10', name: '15 min + 10 s', base: 900, inc: 10 }
	];
	const SAVE_KEY = 'play:current';

	// Setup
	let botId = $state<BotId | 'custom'>('gust');
	let customRating = $state(1200);
	let colourChoice = $state<Colour | 'random'>('white');
	let timeId = $state('none');
	let takebacks = $state(true);
	let hints = $state(false);
	let saved = $state<{ pgn: string; settings: Settings } | null>(null);

	type Settings = {
		botId: BotId | 'custom';
		customRating: number;
		colour: Colour;
		timeId: string;
		takebacks: boolean;
		hints: boolean;
	};

	// Game
	let phase = $state<'setup' | 'playing' | 'over'>('setup');
	let settings = $state<Settings | null>(null);
	let tree = $state.raw<GameTree | null>(null);
	let version = $state(0);
	let currentId = $state('');
	let thinking = $state(false);
	let end = $state<GameEnd | null>(null);
	let clocks = $state({ white: 0, black: 0 });
	let hintShape = $state<DrawShape[]>([]);
	let confirmResign = $state(false);
	let error = $state<string | null>(null);
	let tick: ReturnType<typeof setInterval> | undefined;
	let lastTick = 0;
	/** The low-time warning sounds once per game, when your clock drops below ten seconds. */
	let lowTimeWarned = false;
	let gameToken = 0;

	const bot = $derived<Bot | null>(
		settings && settings.botId !== 'custom' ? BOTS.find((b) => b.id === settings!.botId)! : null
	);
	const botName = $derived(bot ? bot.name : `Custom opponent`);
	const botLabel = $derived(
		bot ? (bot.rating ? `about ${bot.rating}` : 'full strength') : `about ${settings?.customRating}`
	);
	const params = $derived<BotParams>(
		bot ? bot.params : paramsForRating(settings?.customRating ?? 1200)
	);
	const time = $derived(TIMES.find((t) => t.id === settings?.timeId) ?? TIMES[0]);

	const node = $derived.by((): TreeNode | null => {
		void version;
		return tree ? (tree.node(currentId) ?? tree.root) : null;
	});
	const lastNode = $derived.by(() => {
		void version;
		return tree ? tree.mainline().at(-1)! : null;
	});
	const pos = $derived(node ? positionFromFen(node.fen) : null);
	const atEnd = $derived(node !== null && node === lastNode);
	const playerTurn = $derived(
		!!pos && !!settings && pos.turn === settings.colour && phase === 'playing' && atEnd && !thinking
	);
	const lastMove = $derived.by(() => {
		const m = node?.uci ? parseUci(node.uci) : undefined;
		return m ? (chessgroundMove(m) as Key[]) : undefined;
	});

	onMount(async () => {
		const s = (await db.kv.get(SAVE_KEY))?.value as typeof saved;
		if (s?.pgn) saved = s;
	});

	onDestroy(() => {
		clearInterval(tick);
		gameToken++;
		engine.stop();
	});

	function persist() {
		if (!tree || !settings) return;
		db.kv
			.put({
				key: SAVE_KEY,
				value: { pgn: tree.toPgn(), settings: $state.snapshot(settings) },
				updatedAt: Date.now()
			})
			.catch(() => {});
	}

	function headers(s: Settings) {
		const you = 'You';
		const them = `${s.botId === 'custom' ? 'Custom opponent' : BOTS.find((b) => b.id === s.botId)!.name} (AirChess bot)`;
		const h = new Map<string, string>([
			['Event', 'AirChess game against the computer'],
			['Site', 'AirChess'],
			['Date', new Date().toISOString().slice(0, 10).replace(/-/g, '.')],
			['White', s.colour === 'white' ? you : them],
			['Black', s.colour === 'white' ? them : you],
			['Result', '*']
		]);
		const t = TIMES.find((x) => x.id === s.timeId);
		if (t && t.base) h.set('TimeControl', `${t.base}+${t.inc}`);
		return h;
	}

	function begin(s: Settings, pgn?: string) {
		gameToken++;
		settings = s;
		tree = pgn ? GameTree.fromPgn(pgn).tree : GameTree.fromFen();
		if (!pgn) tree.headers = headers(s);
		currentId = tree.mainline().at(-1)!.id;
		version++;
		end = null;
		error = null;
		hintShape = [];
		confirmResign = false;
		phase = 'playing';
		if (!pgn) playSound('start');
		lowTimeWarned = false;
		const t = TIMES.find((x) => x.id === s.timeId)!;
		clocks = { white: t.base * 1000, black: t.base * 1000 };
		engine.newGame();
		clearInterval(tick);
		if (t.base) {
			lastTick = performance.now();
			tick = setInterval(onTick, 200);
		}
		persist();
		checkEnd();
		if (phase === 'playing' && pos?.turn !== s.colour) botMove();
	}

	function start() {
		const colour: Colour =
			colourChoice === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : colourChoice;
		begin({ botId, customRating, colour, timeId, takebacks, hints });
	}

	function onTick() {
		const now = performance.now();
		const dt = now - lastTick;
		lastTick = now;
		if (phase !== 'playing' || !pos) return;
		const side = pos.turn;
		clocks[side] = Math.max(0, clocks[side] - dt);
		if (
			!lowTimeWarned &&
			side === settings?.colour &&
			time.base >= 60 &&
			clocks[side] > 0 &&
			clocks[side] < 10_000
		) {
			lowTimeWarned = true;
			playSound('lowTime');
		}
		if (clocks[side] === 0) {
			finish({ result: side === 'white' ? '0-1' : '1-0', reason: 'time' });
		}
	}

	function fens(): string[] {
		return tree ? tree.mainline().map((n) => n.fen) : [];
	}

	function checkEnd() {
		const e = gameEnd(fens());
		if (e) finish(e);
	}

	function finish(e: GameEnd) {
		end = e;
		phase = 'over';
		thinking = false;
		clearInterval(tick);
		gameToken++;
		engine.stop();
		if (tree) tree.headers.set('Result', e.result);
		db.kv.delete(SAVE_KEY).catch(() => {});
		saved = null;
		const won =
			settings &&
			((e.result === '1-0' && settings.colour === 'white') ||
				(e.result === '0-1' && settings.colour === 'black'));
		if (won) sky.play('clear');
		playSound(won ? 'win' : e.result === '1/2-1/2' ? 'draw' : 'lose');
	}

	function addMove(uci: string): boolean {
		if (!tree || !lastNode) return false;
		const n = tree.play(lastNode.id, uci);
		if (!n) return false;
		currentId = n.id;
		version++;
		if (time.base && settings) {
			// The side that just moved gets its increment.
			const mover = positionFromFen(n.fen).turn === 'white' ? 'black' : 'white';
			clocks[mover] += time.inc * 1000;
		}
		hintShape = [];
		persist();
		checkEnd();
		return true;
	}

	async function botMove() {
		if (!tree || !settings || phase !== 'playing') return;
		const token = gameToken;
		thinking = true;
		const fen = lastNode!.fen;
		const started = performance.now();
		try {
			let uci: string | null;
			if (params.fullStrengthMs) {
				const r = await engine.search(fen, { multipv: 1, movetime: params.fullStrengthMs });
				uci = r.bestmove ?? r.lines[0]?.pv[0] ?? null;
			} else {
				const r = await engine.search(fen, { multipv: params.lines, depth: params.depth });
				const whiteToMove = fen.split(' ')[1] === 'w';
				const candidates = r.lines.map((l) => ({
					uci: l.pv[0],
					cp: scoreForMover(l.score, whiteToMove)
				}));
				uci = chooseMove(fen, candidates, params);
			}
			// Weaker bots take a moment, so the game feels like playing a person.
			const minThink = params.fullStrengthMs ? 0 : 450 + Math.random() * 600;
			const wait = minThink - (performance.now() - started);
			if (wait > 0) await new Promise((r) => setTimeout(r, wait));
			if (token !== gameToken) return;
			thinking = false;
			if (!uci || !addMove(uci)) error = 'The computer could not find a move. Start a new game.';
		} catch {
			if (token !== gameToken) return;
			thinking = false;
			error = engine.error ?? 'The engine stopped. Reload the page to keep playing.';
		}
	}

	function onMove(orig: Key, dest: Key, promotion?: Promotion) {
		if (!playerTurn) return;
		if (addMove(orig + dest + (promotion ?? '')) && phase === 'playing') botMove();
		else version++;
	}

	function takeback() {
		if (!tree || !settings || thinking) return;
		// Take back to the player's last turn: one move if the bot has not replied, two if it has.
		const line = tree.mainline();
		let target = line.at(-1)!;
		const turnOf = (n: TreeNode) => positionFromFen(n.fen).turn;
		do {
			const back = tree.parent(target.id);
			if (!back) break;
			tree.remove(target.id);
			target = back;
		} while (turnOf(target) !== settings.colour);
		currentId = target.id;
		version++;
		hintShape = [];
		if (phase === 'over') {
			phase = 'playing';
			end = null;
			tree.headers.set('Result', '*');
		}
		persist();
	}

	async function hint() {
		if (!lastNode || !playerTurn) return;
		const r = await engine.search(lastNode.fen, { multipv: 1, depth: 12 });
		const best = r.lines[0]?.pv[0];
		if (best)
			hintShape = [
				{ orig: best.slice(0, 2) as Key, dest: best.slice(2, 4) as Key, brush: 'green' }
			];
	}

	function resign() {
		if (!settings) return;
		finish({ result: settings.colour === 'white' ? '0-1' : '1-0', reason: 'resignation' });
	}

	async function review() {
		if (!tree) return;
		const id = await savePgnGame(tree.toPgn(), 'bot');
		await goto(`/review/${id}`);
	}

	async function analyse() {
		if (!tree) return;
		const path = tree
			.mainline()
			.slice(1)
			.map((n) => n.uci!);
		await db.kv.put({
			key: 'analyse:session',
			value: { pgn: tree.toPgn(), path },
			updatedAt: Date.now()
		});
		await goto('/analyse');
	}

	const fmt = (ms: number) => {
		const s = Math.ceil(ms / 1000);
		return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
	};

	const resultText = $derived.by(() => {
		if (!end || !settings) return '';
		if (end.result === '1/2-1/2') return `Draw by ${end.reason}.`;
		const youWon = (end.result === '1-0') === (settings.colour === 'white');
		const how =
			end.reason === 'checkmate'
				? 'by checkmate'
				: end.reason === 'time'
					? 'on time'
					: 'by resignation';
		return youWon ? `You won ${how}!` : `${botName} won ${how}.`;
	});

	const announcement = $derived(node?.san ? `${moveNumber(node)} ${sanToWords(node.san)}` : '');
</script>

<svelte:head>
	<title>Play the computer · AirChess</title>
	<meta
		name="description"
		content="Play chess against computer opponents from beginner to Stockfish at full strength, free in your browser."
	/>
</svelte:head>

{#if phase === 'setup'}
	<div class="setup">
		<h1>Play the computer</h1>
		<p class="muted">
			Every opponent runs on this device. Ratings are AirChess's rough guesses, not Chess.com or
			Lichess ratings, and have not been tuned by testing yet.
		</p>

		{#if saved}
			<div class="panel resume">
				<p>You have a game in progress.</p>
				<button
					class="btn btn-primary"
					type="button"
					onclick={() => begin(saved!.settings, saved!.pgn)}
				>
					Continue it
				</button>
			</div>
		{/if}

		<section class="panel" aria-labelledby="opp-title">
			<h2 id="opp-title">Choose an opponent</h2>
			<div class="bots" role="radiogroup" aria-label="Opponent">
				{#each BOTS as b (b.id)}
					<label class="bot" class:picked={botId === b.id}>
						<input type="radio" name="bot" value={b.id} bind:group={botId} />
						<BotPortrait bot={b.id} size={52} />
						<span class="bot-text">
							<strong>{b.name}</strong>
							<span class="muted small">{b.rating ? `about ${b.rating}` : 'full strength'}</span>
							<span class="small">{b.style}</span>
						</span>
					</label>
				{/each}
				<label class="bot custom" class:picked={botId === 'custom'}>
					<input type="radio" name="bot" value="custom" bind:group={botId} />
					<span class="bot-text">
						<strong>Pick a rating</strong>
						<span class="muted small">About <span class="num">{customRating}</span></span>
					</span>
					<input
						class="slider"
						type="range"
						min="400"
						max="2300"
						step="50"
						bind:value={customRating}
						onfocus={() => (botId = 'custom')}
						aria-label="Opponent rating"
					/>
				</label>
			</div>
		</section>

		<section class="panel options" aria-labelledby="opts-title">
			<h2 id="opts-title">Game options</h2>
			<fieldset>
				<legend>Your colour</legend>
				{#each [['white', 'White'], ['black', 'Black'], ['random', 'Random']] as [v, l] (v)}
					<label class="opt">
						<input type="radio" name="colour" value={v} bind:group={colourChoice} />
						{l}
					</label>
				{/each}
			</fieldset>
			<fieldset>
				<legend>Clock</legend>
				{#each TIMES as t (t.id)}
					<label class="opt">
						<input type="radio" name="time" value={t.id} bind:group={timeId} />
						{t.name}
					</label>
				{/each}
			</fieldset>
			<fieldset>
				<legend>Help</legend>
				<label class="opt">
					<input type="checkbox" bind:checked={takebacks} onchange={() => playSound('switch')} /> Allow
					takebacks
				</label>
				<label class="opt">
					<input type="checkbox" bind:checked={hints} onchange={() => playSound('switch')} /> Allow hints
				</label>
			</fieldset>
			<button class="btn btn-primary start" type="button" onclick={start}>Start the game</button>
		</section>
	</div>
{:else if tree && node && pos && settings}
	<h1 class="visually-hidden">Game against {botName}</h1>
	<p class="visually-hidden" aria-live="polite">{announcement}</p>
	<div class="game">
		<div class="board-col">
			<div class="player-bar">
				{#if bot}<BotPortrait bot={bot.id} size={36} />{/if}
				<span><strong>{botName}</strong> <span class="muted small">{botLabel}</span></span>
				{#if thinking}<span class="muted small thinking">thinking…</span>{/if}
				{#if time.base}
					<span
						class="clock num"
						class:low={clocks[settings.colour === 'white' ? 'black' : 'white'] < 20000}
						class:running={pos.turn !== settings.colour && phase === 'playing'}
					>
						{fmt(clocks[settings.colour === 'white' ? 'black' : 'white'])}
					</span>
				{/if}
			</div>
			<div class="board">
				<Board
					fen={node.fen}
					orientation={settings.colour}
					turnColor={pos.turn}
					{lastMove}
					check={pos.isCheck()}
					dests={playerTurn ? chessgroundDests(pos) : new Map()}
					movableColor={playerTurn ? settings.colour : undefined}
					shapes={hintShape}
					label="Game against {botName}. {playerTurn ? 'Your move.' : ''}"
					{onMove}
				/>
			</div>
			<div class="player-bar">
				<span><strong>You</strong> <span class="muted small">playing {settings.colour}</span></span>
				{#if time.base}
					<span
						class="clock num"
						class:low={clocks[settings.colour] < 20000}
						class:running={pos.turn === settings.colour && phase === 'playing'}
					>
						{fmt(clocks[settings.colour])}
					</span>
				{/if}
			</div>
		</div>

		<aside class="panel side" aria-label="Game">
			<div aria-live="polite">
				{#if phase === 'over'}
					<div class="result">
						<p class="result-text">{resultText}</p>
						<div class="row">
							<button class="btn btn-primary" type="button" onclick={review}>
								Review this game
							</button>
							<button class="btn btn-quiet" type="button" onclick={() => begin(settings!)}>
								Play again
							</button>
							<button class="btn btn-quiet" type="button" onclick={() => (phase = 'setup')}>
								New opponent
							</button>
							<button class="btn btn-quiet" type="button" onclick={analyse}>Analyse</button>
						</div>
					</div>
				{:else if error}
					<p class="msg" role="alert">{error}</p>
				{:else if !atEnd}
					<p class="muted">
						Looking back at an earlier move. <button
							class="link"
							type="button"
							onclick={() => (currentId = lastNode!.id)}
						>
							Back to the game
						</button>
					</p>
				{:else}
					<p>{playerTurn ? 'Your move.' : `${botName} is thinking…`}</p>
				{/if}
			</div>

			<div class="moves">
				<MoveList
					{tree}
					{currentId}
					{version}
					onSelect={(id) => (currentId = id)}
					emptyText={settings.colour === 'white'
						? 'Your move: you have White.'
						: `${botName} moves first.`}
				/>
			</div>

			{#if phase === 'playing'}
				<div class="row">
					{#if settings.hints}
						<button class="btn btn-quiet" type="button" onclick={hint} disabled={!playerTurn}>
							Hint
						</button>
					{/if}
					{#if settings.takebacks}
						<button
							class="btn btn-quiet"
							type="button"
							onclick={takeback}
							disabled={thinking || tree.mainline().length < 2}
						>
							Take back
						</button>
					{/if}
					{#if confirmResign}
						<button class="btn btn-danger" type="button" onclick={resign}>Yes, resign</button>
						<button class="btn btn-quiet" type="button" onclick={() => (confirmResign = false)}>
							Keep playing
						</button>
					{:else}
						<button class="btn btn-quiet" type="button" onclick={() => (confirmResign = true)}>
							Resign
						</button>
					{/if}
				</div>
			{/if}
		</aside>
	</div>
{/if}

<style>
	.setup {
		max-width: 980px;
		margin: 0 auto;
		padding: var(--space-6) var(--space-4) 0;
		display: grid;
		gap: var(--space-4);
	}

	h1 {
		font-size: var(--text-2xl);
	}

	h2 {
		font-size: var(--text-lg);
	}

	.muted {
		color: var(--text-muted);
	}

	.small {
		font-size: var(--text-sm);
	}

	section {
		padding: var(--space-5);
		display: grid;
		gap: var(--space-4);
	}

	.resume {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		flex-wrap: wrap;
	}

	.bots {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: var(--space-2);
	}

	.bot {
		display: grid;
		grid-template-columns: 52px minmax(0, 1fr);
		gap: var(--space-3);
		align-items: center;
		padding: var(--space-3);
		border-radius: var(--radius-control);
		cursor: pointer;
		box-shadow: inset 0 0 0 1px var(--divider);
	}

	.bot:hover {
		background: var(--surface-hover);
	}

	.bot.picked {
		box-shadow: inset 0 0 0 2px var(--action);
		background: var(--surface-2);
	}

	.bot input[type='radio'] {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}

	.bot:has(input[type='radio']:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.bot-text {
		display: grid;
		gap: 2px;
	}

	.custom {
		grid-template-columns: minmax(0, 1fr);
	}

	.slider {
		width: 100%;
		accent-color: var(--action);
		min-height: 32px;
	}

	.options fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-4);
	}

	legend {
		font-weight: 600;
		margin-bottom: var(--space-1);
	}

	.opt {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap);
		cursor: pointer;
	}

	.opt input {
		width: 20px;
		height: 20px;
		margin: 0;
		accent-color: var(--action);
	}

	.start {
		justify-self: start;
	}

	.game {
		display: grid;
		grid-template-columns:
			minmax(0, min(100%, calc(100dvh - var(--header-h) - 150px), 640px))
			minmax(300px, 380px);
		gap: var(--space-5);
		justify-content: center;
		align-items: start;
		padding: var(--space-4);
	}

	.board-col {
		display: grid;
		gap: var(--space-2);
	}

	.board {
		box-shadow: var(--shadow-float);
		border-radius: var(--radius-board);
	}

	.player-bar {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 40px;
		padding: 0 var(--space-2);
		border-radius: var(--radius-control);
		background: var(--surface-1);
	}

	.thinking {
		font-style: italic;
	}

	.clock {
		margin-left: auto;
		padding: 2px var(--space-2);
		border-radius: 4px;
		font-size: var(--text-lg);
		font-weight: 600;
		background: var(--surface-2);
	}

	.clock.running {
		background: var(--action);
		color: var(--action-text);
	}

	.clock.low.running {
		background: var(--label-blunder);
		color: var(--label-blunder-mark);
	}

	.side {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
		align-content: start;
	}

	.moves {
		max-height: 300px;
		overflow: auto;
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.result {
		display: grid;
		gap: var(--space-3);
	}

	.result-text {
		font-size: var(--text-lg);
		font-weight: 600;
	}

	.msg {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		box-shadow: inset 3px 0 0 var(--label-blunder);
	}

	.link {
		border: 0;
		background: none;
		padding: 0;
		color: var(--link);
		text-decoration: underline;
		font: inherit;
		cursor: pointer;
	}

	.btn-danger {
		background: var(--label-blunder);
		color: var(--label-blunder-mark);
	}

	@media (max-width: 900px) {
		.game {
			grid-template-columns: minmax(0, 1fr);
			padding: var(--space-2);
		}

		.board-col {
			max-width: 620px;
			width: 100%;
			justify-self: center;
		}

		.setup {
			padding: var(--space-4) var(--space-3) 0;
		}

		section {
			padding: var(--space-4);
		}
	}
</style>
