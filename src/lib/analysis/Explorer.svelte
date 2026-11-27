<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import {
		explore,
		ExplorerError,
		type ExplorerResult,
		type ExplorerSource
	} from '#lib/lichess/explorer.js';
	import {
		disconnectLichess,
		forgetLichessToken,
		getLichessToken,
		startLichessSignIn
	} from '#lib/lichess/auth.js';

	let { fen, onPlay }: { fen: string; onPlay: (uci: string) => void } = $props();

	let source = $state<ExplorerSource>('masters');
	let token = $state<string | null>(null);
	let tokenChecked = $state(false);
	let result = $state<ExplorerResult | null>(null);
	let loading = $state(false);
	let error = $state<ExplorerError | null>(null);

	onMount(async () => {
		token = await getLichessToken();
		tokenChecked = true;
	});

	$effect(() => {
		const f = fen;
		const s = source;
		const t = token;
		if (!tokenChecked) return;
		if (s === 'lichess' && !t) {
			result = null;
			error = null;
			return;
		}
		const ctrl = new AbortController();
		loading = true;
		error = null;
		// Wait a moment so stepping quickly through moves doesn't send a request per move.
		const timer = setTimeout(() => {
			explore(s, f, s === 'lichess' ? t : null, ctrl.signal)
				.then((r) => {
					result = r;
					loading = false;
				})
				.catch(async (e) => {
					if ((e as Error).name === 'AbortError') return;
					loading = false;
					result = null;
					error =
						e instanceof ExplorerError ? e : new ExplorerError('The explorer failed.', 'other');
					if (error.kind === 'auth') {
						await forgetLichessToken();
						token = null;
					}
				});
		}, 250);
		return () => {
			clearTimeout(timer);
			ctrl.abort();
		};
	});

	const total = (m: { white: number; draws: number; black: number }) => m.white + m.draws + m.black;
	const pct = (n: number, t: number) => (t ? Math.round((n / t) * 100) : 0);
	const fmt = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 });

	async function disconnect() {
		await disconnectLichess();
		token = null;
	}
</script>

<section class="explorer" aria-label="Opening explorer">
	<div class="sources" role="radiogroup" aria-label="Games database">
		<label class:on={source === 'masters'}>
			<input type="radio" name="explorer-source" value="masters" bind:group={source} />
			Masters
		</label>
		<label class:on={source === 'lichess'}>
			<input type="radio" name="explorer-source" value="lichess" bind:group={source} />
			Lichess players
		</label>
	</div>

	{#if source === 'lichess' && tokenChecked && !token}
		<div class="connect">
			<p>
				The Lichess players database needs a free Lichess account. AirChess asks Lichess for no
				permissions beyond knowing it is you, and keeps the sign-in on this device only.
			</p>
			<button
				class="btn btn-primary"
				type="button"
				onclick={() => startLichessSignIn(page.url.pathname)}
			>
				Connect Lichess
			</button>
		</div>
	{:else if error}
		<p class="note" role="alert">{error.message}</p>
	{:else if !result}
		<p class="note" aria-busy="true">Loading the explorer…</p>
	{:else}
		{#if result.opening}
			<p class="opening"><span class="eco">{result.opening.eco}</span> {result.opening.name}</p>
		{/if}
		{#if result.moves.length === 0}
			<p class="note">No games in this database reached this position.</p>
		{:else}
			<table aria-busy={loading}>
				<thead>
					<tr>
						<th scope="col">Move</th>
						<th scope="col" class="games">Games</th>
						<th scope="col">White wins / draws / Black wins</th>
					</tr>
				</thead>
				<tbody>
					{#each result.moves as m (m.uci)}
						{@const t = total(m)}
						<tr>
							<td>
								<button type="button" class="move" onclick={() => onPlay(m.uci)}>{m.san}</button>
							</td>
							<td class="games num">{fmt.format(t)}</td>
							<td>
								<div
									class="bar"
									role="img"
									aria-label="White wins {pct(m.white, t)}%, draws {pct(
										m.draws,
										t
									)}%, Black wins {pct(m.black, t)}%"
								>
									<span class="w" style:width="{pct(m.white, t)}%">
										{pct(m.white, t) >= 14 ? pct(m.white, t) + '%' : ''}
									</span>
									<span class="d" style:width="{pct(m.draws, t)}%">
										{pct(m.draws, t) >= 14 ? pct(m.draws, t) + '%' : ''}
									</span>
									<span class="b" style:width="{pct(m.black, t)}%">
										{pct(m.black, t) >= 14 ? pct(m.black, t) + '%' : ''}
									</span>
								</div>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
		<p class="credit">
			{source === 'masters'
				? 'Over-the-board master games'
				: 'Lichess blitz, rapid and classical games, rated 1600 and up'}, from the Lichess opening
			explorer.
			{#if source === 'lichess' && token}
				<button class="link" type="button" onclick={disconnect}>Disconnect Lichess</button>
			{/if}
		</p>
	{/if}
</section>

<style>
	.explorer {
		display: grid;
		gap: var(--space-3);
	}

	.sources {
		display: flex;
		gap: var(--space-1);
		padding: 3px;
		border-radius: var(--radius-control);
		background: var(--surface-2);
		width: fit-content;
	}

	.sources label {
		display: inline-flex;
		align-items: center;
		min-height: 38px;
		padding: 0 var(--space-3);
		border-radius: 4px;
		font-weight: 500;
		font-size: var(--text-sm);
		cursor: pointer;
	}

	.sources label.on {
		background: var(--surface-1);
		box-shadow: 0 0 0 1px var(--control-border);
	}

	.sources input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}

	.sources label:has(input:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.connect {
		display: grid;
		gap: var(--space-3);
		justify-items: start;
		font-size: var(--text-sm);
	}

	.opening {
		font-weight: 500;
	}

	.eco {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
		margin-right: 4px;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}

	th {
		text-align: left;
		font-weight: 500;
		color: var(--text-muted);
		font-size: var(--text-xs);
		padding: 0 0 var(--space-1);
	}

	td {
		padding: 3px 0;
		border-top: 1px solid var(--divider);
	}

	.games {
		text-align: right;
		padding-right: var(--space-3);
		white-space: nowrap;
	}

	.move {
		min-width: 3.5rem;
		min-height: 32px;
		padding: 0 6px;
		border: 0;
		border-radius: 4px;
		background: none;
		color: var(--text);
		font-weight: 600;
		text-align: left;
		cursor: pointer;
	}

	.move:hover {
		background: var(--surface-hover);
	}

	.bar {
		display: flex;
		height: 20px;
		overflow: hidden;
		border-radius: 3px;
		font-size: 11px;
		font-weight: 600;
		line-height: 20px;
		box-shadow: inset 0 0 0 1px var(--control-border);
	}

	.bar span {
		text-align: center;
		overflow: hidden;
	}

	.w {
		background: #fdfaf0;
		color: #13243d;
	}

	.d {
		background: #8a9bb8;
		color: #0a1530;
	}

	.b {
		background: #0a1530;
		color: #e6edf7;
	}

	.note,
	.credit {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.credit {
		font-size: var(--text-xs);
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
</style>
