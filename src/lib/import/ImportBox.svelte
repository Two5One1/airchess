<script lang="ts">
	import { goto } from '$app/navigation';
	import { parsePgn } from 'chessops/pgn';
	import { fetchChessComGames, fetchLichessGames, ImportError, type RemoteGame } from './remote.js';
	import { savePgnGame, saveRemoteGame } from '#lib/games.js';
	import { GameTree, TreeError } from '#lib/chess/tree.js';
	import { autosync } from '#lib/accounts/autosync.svelte.js';

	type Tab = 'chesscom' | 'lichess' | 'pgn' | 'file';
	const TABS: { id: Tab; name: string }[] = [
		{ id: 'chesscom', name: 'Chess.com' },
		{ id: 'lichess', name: 'Lichess' },
		{ id: 'pgn', name: 'Paste PGN' },
		{ id: 'file', name: 'PGN file' }
	];
	const LAST_USER = (s: string) => `airchess:last-user:${s}`;

	let { idPrefix = 'import' }: { idPrefix?: string } = $props();

	let tab = $state<Tab>('chesscom');
	let username = $state('');
	let pgnText = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);
	let remote = $state<RemoteGame[] | null>(null);
	let pgnGames = $state<{ index: number; label: string; text: string }[] | null>(null);
	let opening = $state<string | null>(null);

	$effect(() => {
		if (tab === 'chesscom' || tab === 'lichess') {
			username = localStorage.getItem(LAST_USER(tab)) ?? '';
		}
		error = null;
		remote = null;
		pgnGames = null;
	});

	async function findGames(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = null;
		remote = null;
		try {
			const list =
				tab === 'chesscom' ? await fetchChessComGames(username) : await fetchLichessGames(username);
			localStorage.setItem(LAST_USER(tab), username.trim());
			remote = list;
		} catch (err) {
			error =
				err instanceof ImportError ? err.message : 'Something went wrong while fetching games.';
		} finally {
			busy = false;
		}
	}

	async function linkThis() {
		if (tab !== 'chesscom' && tab !== 'lichess') return;
		await autosync.link(tab, username);
		autosync.check(true);
	}

	async function reviewRemote(g: RemoteGame) {
		opening = g.sourceId;
		const id = await saveRemoteGame(g);
		await goto(`/review/${id}`);
	}

	function splitPgn(text: string) {
		const games = parsePgn(text).filter((g) => g.moves.children.length);
		if (!games.length) throw new TreeError('No moves could be read from that PGN.');
		// Re-split the text so each game keeps its original PGN.
		const chunks = text.split(/\n(?=\s*\[Event )/).filter((c) => c.trim());
		return games.map((g, i) => ({
			index: i,
			label: `${g.headers.get('White') ?? 'White'} vs ${g.headers.get('Black') ?? 'Black'}${g.headers.get('Date') ? ', ' + g.headers.get('Date') : ''}`,
			text: chunks.length === games.length ? chunks[i] : text
		}));
	}

	async function reviewText(text: string) {
		error = null;
		try {
			const games = splitPgn(text);
			if (games.length > 1) {
				pgnGames = games;
				return;
			}
			GameTree.fromPgn(games[0].text);
			busy = true;
			const id = await savePgnGame(games[0].text);
			await goto(`/review/${id}`);
		} catch (err) {
			error =
				err instanceof TreeError
					? err.message
					: 'That text could not be read as a chess game (PGN).';
		} finally {
			busy = false;
		}
	}

	async function pickPgnGame(text: string) {
		busy = true;
		try {
			GameTree.fromPgn(text);
			const id = await savePgnGame(text);
			await goto(`/review/${id}`);
		} catch {
			error = 'That game could not be read.';
			busy = false;
		}
	}

	async function onFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		if (file.size > 20 * 1024 * 1024) {
			error = 'That file is over 20 MB. Split it into smaller PGN files.';
			return;
		}
		await reviewText(await file.text());
	}

	const date = (t: number) =>
		new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

	function outcome(g: RemoteGame): string {
		const me = g.owner.toLowerCase();
		const iAmWhite = g.white.name.toLowerCase() === me;
		const iAmBlack = g.black.name.toLowerCase() === me;
		if (g.result === '1/2-1/2') return 'Draw';
		if (g.result === '*') return 'Unfinished';
		if (!iAmWhite && !iAmBlack) return g.result === '1-0' ? 'White won' : 'Black won';
		const won = (g.result === '1-0') === iAmWhite;
		return won ? 'Won' : 'Lost';
	}
</script>

<div class="import">
	<div class="tabs" role="tablist" aria-label="Where is the game?">
		{#each TABS as t (t.id)}
			<button
				type="button"
				role="tab"
				id="{idPrefix}-tab-{t.id}"
				aria-selected={tab === t.id}
				aria-controls="{idPrefix}-panel"
				onclick={() => (tab = t.id)}
			>
				{t.name}
			</button>
		{/each}
	</div>

	<div
		class="panel-body"
		id="{idPrefix}-panel"
		role="tabpanel"
		aria-labelledby="{idPrefix}-tab-{tab}"
	>
		{#if tab === 'chesscom' || tab === 'lichess'}
			<form class="user" onsubmit={findGames}>
				<label for="{idPrefix}-user" class="visually-hidden">
					{tab === 'chesscom' ? 'Chess.com' : 'Lichess'} username
				</label>
				<input
					id="{idPrefix}-user"
					type="text"
					bind:value={username}
					placeholder="{tab === 'chesscom' ? 'Chess.com' : 'Lichess'} username"
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					required
				/>
				<button class="btn btn-primary" type="submit" disabled={busy}>
					{busy ? 'Finding games…' : 'Find my games'}
				</button>
			</form>
		{:else if tab === 'pgn'}
			<label for="{idPrefix}-pgn" class="visually-hidden">Game in PGN format</label>
			<textarea
				id="{idPrefix}-pgn"
				rows="5"
				bind:value={pgnText}
				spellcheck="false"
				placeholder={'Paste a game in PGN format:\n1. e4 e5 2. Nf3 Nc6 …'}></textarea>
			<button
				class="btn btn-primary"
				type="button"
				disabled={busy || !pgnText.trim()}
				onclick={() => reviewText(pgnText)}
			>
				Review this game
			</button>
		{:else}
			<label class="btn btn-primary file">
				<input
					class="visually-hidden"
					type="file"
					accept=".pgn,.txt,application/x-chess-pgn,text/plain"
					onchange={onFile}
				/>
				Choose a .pgn file
			</label>
			<p class="hint">Files with many games show a list to choose from.</p>
		{/if}

		<div aria-live="polite">
			{#if error}<p class="error" role="alert">{error}</p>{/if}
		</div>

		{#if remote && (tab === 'chesscom' || tab === 'lichess')}
			<div class="link-offer" aria-live="polite">
				{#if (autosync.linked[tab] ?? '').toLowerCase() === username.trim().toLowerCase()}
					<p class="hint">New games for {username.trim()} arrive in My games by themselves.</p>
				{:else}
					<p class="hint">
						Is this your account? AirChess can fetch its new games every time you open the site.
					</p>
					<button class="btn btn-quiet" type="button" onclick={linkThis}>
						Yes, fetch my new games
					</button>
				{/if}
			</div>
		{/if}

		{#if remote}
			<ul class="games" aria-label="Recent games">
				{#each remote as g (g.sourceId)}
					<li>
						<div class="who">
							<span class="players">
								{g.white.name}{g.white.rating ? ` (${g.white.rating})` : ''}
								<span class="vs">vs</span>
								{g.black.name}{g.black.rating ? ` (${g.black.rating})` : ''}
							</span>
							<span class="meta">{outcome(g)} · {g.timeClass} · {date(g.playedAt)}</span>
						</div>
						<button
							class="btn btn-quiet"
							type="button"
							disabled={opening !== null}
							onclick={() => reviewRemote(g)}
						>
							{opening === g.sourceId ? 'Opening…' : 'Review'}
						</button>
					</li>
				{/each}
			</ul>
		{/if}

		{#if pgnGames}
			<p class="hint">This PGN has {pgnGames.length} games. Pick one to review.</p>
			<ul class="games">
				{#each pgnGames as g (g.index)}
					<li>
						<span class="players">{g.label}</span>
						<button
							class="btn btn-quiet"
							type="button"
							disabled={busy}
							onclick={() => pickPgnGame(g.text)}
						>
							Review
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>

<style>
	.import {
		display: grid;
		gap: var(--space-3);
	}

	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		padding: 3px;
		border-radius: var(--radius-control);
		background: var(--surface-2);
		width: fit-content;
		max-width: 100%;
	}

	.tabs button {
		min-height: 40px;
		padding: 0 var(--space-3);
		border: 0;
		border-radius: 4px;
		background: none;
		color: var(--text);
		font-weight: 500;
		cursor: pointer;
	}

	.tabs button[aria-selected='true'] {
		background: var(--surface-1);
		box-shadow: 0 0 0 1px var(--control-border);
	}

	.panel-body {
		display: grid;
		gap: var(--space-3);
	}

	.user {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.user input {
		flex: 1 1 14rem;
		min-width: 0;
	}

	textarea {
		width: 100%;
		resize: vertical;
	}

	.panel-body > .btn {
		justify-self: start;
	}

	.file:focus-within {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.error {
		font-size: var(--text-sm);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		box-shadow: inset 3px 0 0 var(--label-blunder);
	}

	.link-offer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		margin-top: var(--space-2);
	}

	.games {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		max-height: 360px;
		overflow: auto;
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.games li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-3);
		border-top: 1px solid var(--divider);
	}

	.games li:first-child {
		border-top: 0;
	}

	.who {
		display: grid;
		min-width: 0;
	}

	.players {
		font-weight: 500;
		overflow-wrap: anywhere;
	}

	.vs {
		color: var(--text-muted);
		font-weight: 400;
		margin: 0 2px;
	}

	.meta {
		color: var(--text-muted);
		font-size: var(--text-sm);
		text-transform: capitalize;
	}
</style>
