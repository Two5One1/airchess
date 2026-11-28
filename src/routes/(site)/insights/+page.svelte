<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import {
		fetchChessComGames,
		fetchLichessGames,
		ImportError,
		type RemoteGame
	} from '#lib/import/remote.js';
	import { instantStats, toPlayerGames, type PlayerGame, type Tally } from '#lib/insights/stats.js';
	import { scanGame, type GameScan, type Phase } from '#lib/insights/scan.js';
	import { findings } from '#lib/insights/findings.js';
	import AccuracyChart from '#lib/insights/AccuracyChart.svelte';
	import { saveRemoteGame } from '#lib/games.js';
	import { db } from '#lib/db.js';
	import { engine } from '#lib/engine/engine.svelte.js';
	import { playSound } from '#lib/sound/sound.js';

	type Source = 'chesscom' | 'lichess';
	type Saved = {
		source: Source;
		user: string;
		count: number;
		fetchedAt: number;
		games: RemoteGame[];
	};
	const LAST_KEY = 'insights:last';
	const scanKey = (s: Source, u: string) => `insights:scan:${s}:${u.toLowerCase()}`;

	let source = $state<Source>('chesscom');
	let username = $state('');
	let count = $state(100);
	let timeClass = $state('all');
	let loading = $state(false);
	let error = $state<string | null>(null);
	let report = $state<Saved | null>(null);
	let scans = $state(new Map<string, GameScan>());
	let scanning = $state(false);
	let scanError = $state<string | null>(null);
	let opening = $state<string | null>(null);
	let controller: AbortController | null = null;

	const allGames = $derived(report ? toPlayerGames(report.games) : []);
	const timeClasses = $derived([...new Set(allGames.map((g) => g.game.timeClass))]);
	const games = $derived(
		timeClass === 'all' ? allGames : allGames.filter((g) => g.game.timeClass === timeClass)
	);
	const stats = $derived(instantStats(games));
	const found = $derived(findings(stats, games, scans));
	const scannedHere = $derived(games.filter((g) => scans.has(g.game.sourceId)));
	const chartPoints = $derived(
		[...scannedHere]
			.sort((a, b) => a.game.playedAt - b.game.playedAt)
			.filter((g) => scans.get(g.game.sourceId)!.accuracy !== null)
			.map((g) => ({
				acc: scans.get(g.game.sourceId)!.accuracy!,
				date: dateText(g.game.playedAt),
				opponent: g.colour === 'white' ? g.game.black.name : g.game.white.name,
				result: g.points === 1 ? 'Won' : g.points === 0 ? 'Lost' : 'Drew'
			}))
	);
	const phaseErrors = $derived.by(() => {
		const out: Record<Phase, { blunders: number; mistakes: number }> = {
			opening: { blunders: 0, mistakes: 0 },
			middlegame: { blunders: 0, mistakes: 0 },
			endgame: { blunders: 0, mistakes: 0 }
		};
		for (const g of scannedHere) {
			for (const e of scans.get(g.game.sourceId)!.errors) {
				if (e.label === 'blunder') out[e.phase].blunders++;
				else out[e.phase].mistakes++;
			}
		}
		return out;
	});

	function dateText(t: number) {
		return new Date(t).toLocaleDateString('en-GB', {
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		});
	}

	onMount(async () => {
		const saved = (await db.kv.get(LAST_KEY))?.value as Saved | undefined;
		if (saved) {
			report = saved;
			source = saved.source;
			username = saved.user;
			count = saved.count;
			await loadScans();
		} else {
			username = localStorage.getItem(`airchess:last-user:${source}`) ?? '';
		}
	});

	onDestroy(() => stopScan());

	async function loadScans() {
		if (!report) return;
		const v = (await db.kv.get(scanKey(report.source, report.user)))?.value as
			Record<string, GameScan> | undefined;
		scans = new Map(Object.entries(v ?? {}));
	}

	async function build(e: SubmitEvent) {
		e.preventDefault();
		stopScan();
		loading = true;
		error = null;
		try {
			const list =
				source === 'chesscom'
					? await fetchChessComGames(username, count)
					: await fetchLichessGames(username, count);
			localStorage.setItem(`airchess:last-user:${source}`, username.trim());
			report = {
				source,
				user: username.trim(),
				count,
				fetchedAt: Date.now(),
				games: list.slice(0, count)
			};
			timeClass = 'all';
			await db.kv.put({ key: LAST_KEY, value: $state.snapshot(report), updatedAt: Date.now() });
			await loadScans();
		} catch (err) {
			error =
				err instanceof ImportError ? err.message : 'Something went wrong while fetching games.';
		} finally {
			loading = false;
		}
	}

	async function startScan() {
		if (!report) return;
		controller = new AbortController();
		const signal = controller.signal;
		scanning = true;
		scanError = null;
		const key = scanKey(report.source, report.user);
		try {
			await engine.start();
			let complete = true;
			for (const g of [...allGames].sort((a, b) => b.game.playedAt - a.game.playedAt)) {
				if (signal.aborted) {
					complete = false;
					break;
				}
				if (scans.has(g.game.sourceId)) continue;
				const result = await scanGame(g, signal);
				if (!result) {
					complete = false;
					break;
				}
				scans = new Map(scans).set(g.game.sourceId, result);
				await db.kv.put({ key, value: Object.fromEntries(scans), updatedAt: Date.now() });
			}
			if (complete) playSound('done');
		} catch {
			scanError =
				engine.error ?? 'The engine stopped. Your progress is saved; press Continue to carry on.';
		} finally {
			scanning = false;
		}
	}

	function stopScan() {
		controller?.abort();
		controller = null;
		engine.stop();
	}

	async function openExample(g: PlayerGame, ply?: number) {
		opening = g.game.sourceId;
		const id = await saveRemoteGame(g.game);
		await goto(`/review/${id}${ply ? `?ply=${ply}` : ''}`);
	}

	const pct = (t: Tally) => (t.n ? `${Math.round(t.score)}%` : '–');
	const ENDINGS: Record<string, string> = {
		checkmate: 'Checkmate',
		resignation: 'Resignation',
		time: 'On time',
		draw: 'Draw',
		abandoned: 'Abandoned',
		other: 'Other'
	};
</script>

<svelte:head>
	<title>Insights · AirChess</title>
	<meta
		name="description"
		content="Free patterns across your Chess.com or Lichess games: openings, time trouble, blunders and more."
	/>
</svelte:head>

<div class="page">
	<section class="panel form-panel">
		<h1>Insights</h1>
		<p class="muted">
			Patterns across many of your games: openings, results, the clock, and where your mistakes
			happen.
		</p>
		<form class="form" onsubmit={build}>
			<div class="sources" role="radiogroup" aria-label="Site">
				<label class:on={source === 'chesscom'}>
					<input type="radio" name="src" value="chesscom" bind:group={source} /> Chess.com
				</label>
				<label class:on={source === 'lichess'}>
					<input type="radio" name="src" value="lichess" bind:group={source} /> Lichess
				</label>
			</div>
			<label class="field grow">
				<span>Username</span>
				<input
					type="text"
					bind:value={username}
					required
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
				/>
			</label>
			<label class="field">
				<span>Games</span>
				<select bind:value={count}>
					<option value={50}>Last 50</option>
					<option value={100}>Last 100</option>
					<option value={200}>Last 200</option>
				</select>
			</label>
			<button class="btn btn-primary" type="submit" disabled={loading}>
				{loading ? 'Fetching games…' : 'Build my report'}
			</button>
		</form>
		<div aria-live="polite">
			{#if error}<p class="msg bad" role="alert">{error}</p>{/if}
		</div>
	</section>

	{#if report && games.length === 0 && !loading}
		<section class="panel"><p>No finished games for {report.user} in this selection.</p></section>
	{:else if report && games.length}
		<section class="panel head-panel" aria-labelledby="report-title">
			<div class="head-row">
				<h2 id="report-title">{report.user}: last {allGames.length} games</h2>
				{#if timeClasses.length > 1}
					<label class="field inline">
						<span>Time control</span>
						<select bind:value={timeClass}>
							<option value="all">All</option>
							{#each timeClasses as t (t)}<option value={t}>{t}</option>{/each}
						</select>
					</label>
				{/if}
			</div>
			<p class="muted small">Fetched {dateText(report.fetchedAt)}. Saved on this device.</p>
			<div class="tiles">
				<div class="tile">
					<span class="big num">{stats.overall.n}</span><span class="muted small">games</span>
				</div>
				<div class="tile">
					<span class="big num">{pct(stats.overall)}</span><span class="muted small">score</span>
				</div>
				<div class="tile">
					<span class="big num">
						{stats.overall.wins}/{stats.overall.draws}/{stats.overall.losses}
					</span><span class="muted small">won / drawn / lost</span>
				</div>
				<div class="tile">
					<span class="big num">{pct(stats.white)}</span><span class="muted small">
						as White ({stats.white.n})
					</span>
				</div>
				<div class="tile">
					<span class="big num">{pct(stats.black)}</span><span class="muted small">
						as Black ({stats.black.n})
					</span>
				</div>
			</div>
		</section>

		<section class="panel" aria-labelledby="find-title">
			<h2 id="find-title">What stands out</h2>
			{#if found.length === 0}
				<p class="muted">
					Nothing stands out strongly yet. {scannedHere.length < 10
						? 'Checking your games with the engine below can show more.'
						: ''}
				</p>
			{:else}
				<ul class="findings">
					{#each found as f (f.id)}
						<li>
							<p>{f.text}</p>
							{#if f.examples.length}
								<div class="examples">
									{#each f.examples as ex, i (i)}
										<button
											class="btn btn-quiet small-btn"
											type="button"
											disabled={opening !== null}
											onclick={() => openExample(ex.game, ex.ply)}
										>
											{opening === ex.game.game.sourceId
												? 'Opening…'
												: `Review vs ${ex.game.colour === 'white' ? ex.game.game.black.name : ex.game.game.white.name}${ex.ply ? `, move ${Math.ceil(ex.ply / 2)}` : ''}`}
										</button>
									{/each}
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<div class="grid">
			<section class="panel" aria-labelledby="open-title">
				<h2 id="open-title">Openings</h2>
				{#each ['white', 'black'] as const as c (c)}
					{@const rows = stats.openings.filter((o) => o.colour === c).slice(0, 6)}
					<h3>As {c === 'white' ? 'White' : 'Black'}</h3>
					{#if rows.length}
						<table>
							<thead>
								<tr>
									<th scope="col">Opening</th><th scope="col" class="r">Games</th><th
										scope="col"
										class="r"
									>
										W/D/L
									</th><th scope="col" class="r">Score</th>
								</tr>
							</thead>
							<tbody>
								{#each rows as o (o.name)}
									<tr>
										<td>{o.name}</td><td class="r num">{o.n}</td><td class="r num">
											{o.wins}/{o.draws}/{o.losses}
										</td><td class="r num">{pct(o)}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					{:else}<p class="muted small">No games.</p>{/if}
				{/each}
			</section>

			<section class="panel" aria-labelledby="more-title">
				<h2 id="more-title">Results</h2>
				<h3>Against opponents rated</h3>
				<table>
					<thead>
						<tr>
							<th scope="col">Opponent</th><th scope="col" class="r">Games</th><th
								scope="col"
								class="r"
							>
								Score
							</th>
						</tr>
					</thead>
					<tbody>
						<tr>
							<td>100+ higher</td><td class="r num">{stats.vsRating.higher.n}</td><td class="r num">
								{pct(stats.vsRating.higher)}
							</td>
						</tr>
						<tr>
							<td>Within 100</td><td class="r num">{stats.vsRating.similar.n}</td><td class="r num">
								{pct(stats.vsRating.similar)}
							</td>
						</tr>
						<tr>
							<td>100+ lower</td><td class="r num">{stats.vsRating.lower.n}</td><td class="r num">
								{pct(stats.vsRating.lower)}
							</td>
						</tr>
					</tbody>
				</table>
				<h3>How games ended</h3>
				<table>
					<thead>
						<tr>
							<th scope="col">Ending</th><th scope="col" class="r">Won</th><th
								scope="col"
								class="r"
							>
								Lost
							</th><th scope="col" class="r">Drawn</th>
						</tr>
					</thead>
					<tbody>
						{#each stats.endings as e (e.ending)}
							<tr>
								<td>{ENDINGS[e.ending]}</td><td class="r num">{e.won}</td><td class="r num">
									{e.lost}
								</td><td class="r num">{e.drawn}</td>
							</tr>
						{/each}
					</tbody>
				</table>
				<h3>The clock</h3>
				{#if stats.clock.withClock}
					<p class="small">
						Short of time (last tenth of the clock) in <span class="num">
							{stats.clock.timeTrouble}
						</span>
						of
						<span class="num">{stats.clock.withClock}</span> games{stats.clock.troubleScore !== null
							? `, scoring ${Math.round(stats.clock.troubleScore)}% in them`
							: ''}. Lost on time <span class="num">{stats.clock.lostOnTime}</span> times.
					</p>
				{:else}<p class="muted small">These games have no clock data.</p>{/if}
				<h3>After a loss</h3>
				<p class="small">
					{#if stats.afterLoss.n}
						You score <span class="num">{pct(stats.afterLoss)}</span> in the game straight after a
						loss (<span class="num">{stats.afterLoss.n}</span> games), against
						<span class="num">{pct(stats.overall)}</span> overall.
					{:else}No games straight after a loss in this selection.{/if}
				</p>
			</section>
		</div>

		<section class="panel" aria-labelledby="engine-title">
			<h2 id="engine-title">With the engine</h2>
			<p class="muted small">
				Stockfish checks each game on this device (depth 10, a quick look), newest first. Lichess
				games it has already analysed use Lichess's own evaluations. Progress is saved, so you can
				stop and continue later.
			</p>
			<div class="scan-row" aria-live="polite">
				<p>
					<span class="num">{scannedHere.length}</span> of <span class="num">{games.length}</span> games
					checked
				</p>
				<progress max={games.length} value={scannedHere.length}></progress>
				{#if scanning}
					<button class="btn btn-quiet" type="button" onclick={stopScan}>Pause</button>
				{:else if scannedHere.length < allGames.length}
					<button class="btn btn-primary" type="button" onclick={startScan}>
						{scans.size ? 'Continue checking' : 'Check my games'}
					</button>
				{/if}
			</div>
			{#if scanError}<p class="msg bad" role="alert">{scanError}</p>{/if}
			{#if chartPoints.length >= 2}
				<AccuracyChart points={chartPoints} title="Your accuracy, game by game" />
			{/if}
			{#if scannedHere.length}
				<h3>Mistakes and blunders by stage of the game</h3>
				<table>
					<thead>
						<tr>
							<th scope="col">Stage</th><th scope="col" class="r">Mistakes</th><th
								scope="col"
								class="r"
							>
								Blunders
							</th>
						</tr>
					</thead>
					<tbody>
						{#each ['opening', 'middlegame', 'endgame'] as const as p (p)}
							<tr>
								<td>
									{p === 'opening'
										? 'Opening (moves 1 to 10)'
										: p === 'middlegame'
											? 'Middlegame'
											: 'Endgame'}
								</td><td class="r num">{phaseErrors[p].mistakes}</td><td class="r num">
									{phaseErrors[p].blunders}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</section>
	{/if}
</div>

<style>
	.page {
		max-width: 1080px;
		margin: 0 auto;
		padding: var(--space-6) var(--space-4) 0;
		display: grid;
		gap: var(--space-4);
	}

	section {
		padding: var(--space-5);
		display: grid;
		gap: var(--space-3);
		align-content: start;
	}

	h1 {
		font-size: var(--text-2xl);
	}

	h2 {
		font-size: var(--text-xl);
	}

	h3 {
		font-size: var(--text-md);
		margin-top: var(--space-2);
	}

	.muted {
		color: var(--text-muted);
	}

	.small {
		font-size: var(--text-sm);
	}

	.form {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		align-items: end;
	}

	.sources {
		display: flex;
		gap: var(--space-1);
		padding: 3px;
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.sources label {
		display: inline-flex;
		align-items: center;
		min-height: 38px;
		padding: 0 var(--space-3);
		border-radius: 4px;
		font-weight: 500;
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

	.field {
		display: grid;
		gap: var(--space-1);
		font-size: var(--text-sm);
		font-weight: 500;
	}

	.field.grow {
		flex: 1 1 12rem;
	}

	.field.inline {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.msg {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.msg.bad {
		box-shadow: inset 3px 0 0 var(--label-blunder);
	}

	.head-row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		justify-content: space-between;
		align-items: center;
	}

	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
		gap: var(--space-2);
	}

	.tile {
		display: grid;
		padding: var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.big {
		font-size: var(--text-xl);
		font-weight: 600;
	}

	.findings {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-3);
	}

	.findings li {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.findings p {
		font-weight: 500;
	}

	.examples {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.small-btn {
		min-height: 40px;
		font-size: var(--text-sm);
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
		gap: var(--space-4);
		align-items: start;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}

	th {
		text-align: left;
		color: var(--text-muted);
		font-weight: 500;
	}

	th,
	td {
		padding: 4px var(--space-2) 4px 0;
		border-top: 1px solid var(--divider);
	}

	.r {
		text-align: right;
	}

	.scan-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}

	progress {
		flex: 1 1 140px;
		height: 8px;
		accent-color: var(--action);
	}

	@media (max-width: 760px) {
		.page {
			padding: var(--space-4) var(--space-3) 0;
		}

		section {
			padding: var(--space-4);
		}
	}
</style>
