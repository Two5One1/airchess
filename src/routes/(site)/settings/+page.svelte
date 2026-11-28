<script lang="ts">
	import { onMount } from 'svelte';
	import { appearance, type SkyPref, type ThemePref } from '#lib/appearance.svelte.js';
	import {
		prefs,
		BOARD_COLOURS,
		PIECE_SETS,
		REVIEW_DEPTH_OPTIONS,
		SOUND_SETS,
		type BoardColours
	} from '#lib/prefs.svelte.js';
	import { playSound } from '#lib/sound/sound.js';
	import AccountsPanel from '#lib/accounts/AccountsPanel.svelte';
	import SyncPanel from '#lib/sync/SyncPanel.svelte';
	import { db, requestPersistence } from '#lib/db.js';
	import {
		BackupError,
		backupFileName,
		deleteEverything,
		downloadJson,
		importBackup,
		makeBackup,
		parseBackup,
		type ImportResult
	} from '#lib/backup.js';
	import StaticBoard from '#lib/board/StaticBoard.svelte';

	const PREVIEW = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';

	const THEMES: { id: ThemePref; name: string; hint: string }[] = [
		{ id: 'device', name: 'Follow device', hint: 'Day or Night to match your device setting' },
		{ id: 'day', name: 'Day', hint: 'Sunny sky, always' },
		{ id: 'night', name: 'Night', hint: 'Moon and stars, always' },
		{ id: 'clock', name: 'Follow the clock', hint: 'Day from 07:00 to 19:00, Night otherwise' }
	];
	const SKY: { id: SkyPref; name: string; hint: string }[] = [
		{ id: 'full', name: 'Full', hint: 'Drifting clouds, and the sky reacts to your moves' },
		{ id: 'calm', name: 'Calm', hint: 'Drifting clouds only' },
		{ id: 'off', name: 'Off', hint: 'A still sky' }
	];

	/** A soft tick when a switch or choice changes. */
	const tick = () => playSound('switch');

	let sampleTimers: ReturnType<typeof setTimeout>[] = [];
	function sample() {
		sampleTimers.forEach(clearTimeout);
		playSound('move');
		sampleTimers = [
			setTimeout(() => playSound('capture'), 450),
			setTimeout(() => {
				playSound('move');
				playSound('check');
			}, 900),
			setTimeout(() => playSound('solved'), 1500)
		];
	}

	const volumePct = $derived(Math.round(prefs.volume * 100));

	type Usage = { bytes: number | null; games: number; persisted: boolean | null };
	let usage = $state<Usage | null>(null);
	let usageError = $state(false);

	async function loadUsage() {
		try {
			const [estimate, games, persisted] = await Promise.all([
				navigator.storage?.estimate?.() ?? Promise.resolve(undefined),
				db.games.count(),
				navigator.storage?.persisted?.() ?? Promise.resolve(null)
			]);
			usage = { bytes: estimate?.usage ?? null, games, persisted };
			usageError = false;
		} catch {
			usageError = true;
		}
	}

	onMount(loadUsage);

	function formatBytes(n: number) {
		if (n < 1024) return `${n} bytes`;
		if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
		return `${(n / 1024 / 1024).toFixed(1)} MB`;
	}

	let exportState = $state<'idle' | 'working' | 'done' | 'error'>('idle');
	async function exportBackup() {
		exportState = 'working';
		try {
			downloadJson(await makeBackup(), backupFileName());
			exportState = 'done';
		} catch {
			exportState = 'error';
		}
	}

	let importState = $state<
		| { kind: 'idle' }
		| { kind: 'working' }
		| { kind: 'done'; r: ImportResult }
		| { kind: 'error'; msg: string }
	>({ kind: 'idle' });

	async function onImport(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		importState = { kind: 'working' };
		try {
			const r = await importBackup(parseBackup(await file.text()));
			await requestPersistence();
			prefs.reload();
			importState = { kind: 'done', r };
			loadUsage();
		} catch (err) {
			importState = {
				kind: 'error',
				msg:
					err instanceof BackupError
						? err.message
						: 'The backup could not be read. Nothing on this device was changed.'
			};
		}
	}

	let confirmDialog: HTMLDialogElement;
	let deleting = $state(false);
	let deleteError = $state(false);

	async function confirmDelete() {
		deleting = true;
		deleteError = false;
		try {
			await deleteEverything();
			location.reload();
		} catch {
			deleting = false;
			deleteError = true;
		}
	}
</script>

<svelte:head>
	<title>Settings · AirChess</title>
</svelte:head>

<div class="page">
	<h1>Settings</h1>
	<p class="intro">Settings are saved on this device straight away.</p>

	<section class="panel" aria-labelledby="look">
		<h2 id="look">Look and feel</h2>

		<fieldset>
			<legend>Theme</legend>
			{#each THEMES as t (t.id)}
				<label class="option">
					<input
						type="radio"
						name="theme"
						checked={appearance.themePref === t.id}
						onchange={() => {
							appearance.setTheme(t.id);
							tick();
						}}
					/>
					<span><strong>{t.name}</strong><span class="hint">{t.hint}</span></span>
				</label>
			{/each}
		</fieldset>

		<fieldset>
			<legend>Sky animation</legend>
			{#each SKY as s (s.id)}
				<label class="option">
					<input
						type="radio"
						name="sky"
						checked={appearance.skyPref === s.id}
						onchange={() => {
							appearance.setSky(s.id);
							tick();
						}}
					/>
					<span><strong>{s.name}</strong><span class="hint">{s.hint}</span></span>
				</label>
			{/each}
		</fieldset>
	</section>

	<section class="panel board-section" aria-labelledby="board">
		<div class="board-options">
			<h2 id="board">Board</h2>
			<fieldset>
				<legend>Board colours</legend>
				{#each BOARD_COLOURS as b (b.id)}
					<label class="option">
						<input
							type="radio"
							name="board"
							checked={prefs.board === b.id}
							onchange={() => {
								prefs.board = b.id as BoardColours;
								tick();
							}}
						/>
						<span class="swatch" data-board={b.id} aria-hidden="true"><i></i><i></i></span>
						<strong>{b.name}</strong>
					</label>
				{/each}
			</fieldset>

			<fieldset>
				<legend>Pieces</legend>
				{#each PIECE_SETS as p (p.id)}
					<label class="option">
						<input
							type="radio"
							name="pieces"
							checked={prefs.pieces === p.id}
							onchange={() => {
								prefs.pieces = p.id;
								tick();
							}}
						/>
						<strong>{p.name}</strong>
					</label>
				{/each}
			</fieldset>

			<label class="option check">
				<input
					type="checkbox"
					checked={prefs.coordinates}
					onchange={(e) => {
						prefs.coordinates = e.currentTarget.checked;
						tick();
					}}
				/>
				<strong>Show coordinates on the board</strong>
			</label>
		</div>
		<div class="board-preview">
			<StaticBoard
				fen={PREVIEW}
				pieceSet={prefs.pieces}
				coordinates={prefs.coordinates}
				label="Preview of the board with your chosen colours and pieces"
			/>
		</div>
	</section>

	<section class="panel" aria-labelledby="sound-title">
		<h2 id="sound-title">Sound</h2>
		<label class="option check">
			<input
				type="checkbox"
				checked={prefs.sound}
				onchange={(e) => {
					prefs.sound = e.currentTarget.checked;
					tick();
				}}
			/>
			<span>
				<strong>Play sounds</strong><span class="hint">
					Moves, captures, checks, puzzle and game results, lesson stars and the Day/Night switch
				</span>
			</span>
		</label>

		<div class="volume">
			<label for="volume"><strong>Volume</strong></label>
			<input
				id="volume"
				type="range"
				min="0"
				max="100"
				step="5"
				value={volumePct}
				disabled={!prefs.sound}
				aria-valuetext="{volumePct} percent"
				oninput={(e) => (prefs.volume = Number(e.currentTarget.value) / 100)}
				onchange={() => playSound('move')}
			/>
			<span class="num">{volumePct}%</span>
		</div>

		<fieldset disabled={!prefs.sound}>
			<legend>Sound set</legend>
			{#each SOUND_SETS as s (s.id)}
				<label class="option">
					<input
						type="radio"
						name="sound-set"
						checked={prefs.soundSet === s.id}
						onchange={() => {
							prefs.soundSet = s.id;
							sample();
						}}
					/>
					<span><strong>{s.name}</strong><span class="hint">{s.hint}</span></span>
				</label>
			{/each}
		</fieldset>

		<div class="actions">
			<button class="btn btn-quiet" type="button" onclick={sample} disabled={!prefs.sound}>
				Play a sample
			</button>
		</div>
	</section>

	<section class="panel" aria-labelledby="engine-title">
		<h2 id="engine-title">Game review</h2>
		<fieldset>
			<legend>Review depth</legend>
			{#each REVIEW_DEPTH_OPTIONS as o (o.id)}
				<label class="option">
					<input
						type="radio"
						name="review-depth"
						checked={prefs.reviewDepth === o.id}
						onchange={() => {
							prefs.reviewDepth = o.id;
							tick();
						}}
					/>
					<span><strong>{o.name}</strong><span class="hint">{o.hint}</span></span>
				</label>
			{/each}
		</fieldset>
		<p class="hint">
			Reviews run on this device, so a deeper setting takes longer on slower phones. Changing it
			applies to the next review you open.
		</p>
	</section>

	<AccountsPanel />
	<SyncPanel />

	<section class="panel" aria-labelledby="data">
		<h2 id="data">Your data</h2>
		<p>
			Everything you do in AirChess is saved in this browser, on this device. It is not sent
			anywhere. Clearing your browser's site data deletes it, so export a backup now and then.
		</p>

		<div class="usage" aria-live="polite">
			{#if usageError}
				<p>Storage details are not available in this browser.</p>
			{:else if !usage}
				<p class="hint">Checking storage…</p>
			{:else}
				<p>
					<span class="num">{usage.games}</span>
					{usage.games === 1 ? 'game' : 'games'} saved{#if usage.bytes !== null}, using about
						<span class="num">{formatBytes(usage.bytes)}</span>{/if}.
				</p>
			{/if}
		</div>

		<div class="actions">
			<button
				class="btn btn-primary"
				type="button"
				onclick={exportBackup}
				disabled={exportState === 'working'}
			>
				{exportState === 'working' ? 'Preparing backup…' : 'Export backup'}
			</button>
			<label class="btn btn-quiet file">
				<input
					class="visually-hidden"
					type="file"
					accept=".json,application/json"
					onchange={onImport}
				/>
				Import backup
			</label>
		</div>

		<div aria-live="polite" class="messages">
			{#if exportState === 'done'}
				<p>Backup saved to your downloads as {backupFileName()}.</p>
			{:else if exportState === 'error'}
				<p class="error">The backup could not be created. Try again, or try another browser.</p>
			{/if}
			{#if importState.kind === 'working'}
				<p>Reading the backup…</p>
			{:else if importState.kind === 'done'}
				<p>
					Backup imported: {importState.r.added} added, {importState.r.updated} updated{#if importState.r.keptNewer},
						{importState.r.keptNewer} kept because this device had a newer copy{/if}.
				</p>
			{:else if importState.kind === 'error'}
				<p class="error">{importState.msg}</p>
			{/if}
		</div>

		<div class="danger">
			<h3>Delete all AirChess data</h3>
			<p>Removes every game, review, setting and score from this browser.</p>
			<button class="btn btn-quiet" type="button" onclick={() => confirmDialog.showModal()}>
				Delete all data…
			</button>
		</div>
	</section>
</div>

<dialog bind:this={confirmDialog} aria-labelledby="confirm-title">
	<h2 id="confirm-title">Delete everything?</h2>
	<p>
		This removes all your AirChess games, reviews, settings and scores from this browser. It cannot
		be undone. Export a backup first if you might want them back.
	</p>
	<p>
		If sync is on, it is turned off on this device. The synced copy is not deleted, so your other
		devices keep their data.
	</p>
	{#if deleteError}
		<p class="error" role="alert">Something went wrong and nothing was deleted. Try again.</p>
	{/if}
	<div class="actions">
		<button class="btn btn-danger" type="button" onclick={confirmDelete} disabled={deleting}>
			{deleting ? 'Deleting…' : 'Delete everything'}
		</button>
		<button class="btn btn-quiet" type="button" onclick={() => confirmDialog.close()}>
			Cancel
		</button>
	</div>
</dialog>

<style>
	.page {
		max-width: 860px;
		margin: 0 auto;
		padding: var(--space-6) var(--space-4) 0;
		display: grid;
		gap: var(--space-5);
	}

	h1 {
		font-size: var(--text-2xl);
	}

	.intro {
		margin-top: calc(var(--space-3) * -1);
	}

	section {
		padding: var(--space-5);
		display: grid;
		gap: var(--space-4);
		align-content: start;
	}

	h2 {
		font-size: var(--text-xl);
	}

	h3 {
		font-size: var(--text-lg);
	}

	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		display: grid;
		gap: var(--space-1);
	}

	legend {
		font-weight: 600;
		margin-bottom: var(--space-2);
	}

	.option {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap);
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-control);
		cursor: pointer;
	}

	.option:hover {
		background: var(--surface-hover);
	}

	.option input {
		flex: none;
		width: 20px;
		height: 20px;
		margin: 0;
		accent-color: var(--action);
	}

	.option strong {
		font-weight: 500;
	}

	.option > span:not(.swatch) {
		display: grid;
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.swatch {
		display: inline-grid;
		grid-template-columns: 1fr 1fr;
		width: 36px;
		height: 18px;
		border-radius: 3px;
		overflow: hidden;
		box-shadow: 0 0 0 1px var(--control-border);
	}

	.swatch i:first-child {
		background: var(--board-light);
	}

	.swatch i:last-child {
		background: var(--board-dark);
	}

	.volume {
		display: grid;
		grid-template-columns: auto minmax(0, 18rem) 3.5em;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap);
		padding: 0 var(--space-2);
	}

	.volume label strong {
		font-weight: 500;
	}

	.volume input {
		width: 100%;
		margin: 0;
		accent-color: var(--action);
	}

	.volume input:disabled,
	fieldset:disabled {
		opacity: 0.55;
	}

	.board-section {
		grid-template-columns: minmax(0, 1fr) minmax(0, 300px);
		align-items: start;
		gap: var(--space-5);
	}

	.board-options {
		display: grid;
		gap: var(--space-4);
	}

	.board-preview {
		position: sticky;
		top: calc(var(--header-h) + var(--space-4));
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.file:focus-within {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.messages:empty {
		display: none;
	}

	.error {
		color: var(--text);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		box-shadow: inset 3px 0 0 var(--label-blunder);
	}

	.danger {
		display: grid;
		gap: var(--space-2);
		justify-items: start;
		padding-top: var(--space-4);
		border-top: 1px solid var(--divider);
	}

	dialog {
		max-width: min(30rem, calc(100vw - 2 * var(--space-4)));
		padding: var(--space-5);
		border: 0;
		border-radius: var(--radius-panel);
		background: var(--surface-1);
		color: var(--text);
		box-shadow: var(--shadow-float);
	}

	dialog[open] {
		display: grid;
		gap: var(--space-4);
	}

	dialog::backdrop {
		background: rgb(10 21 48 / 0.55);
	}

	.btn-danger {
		background: var(--label-blunder);
		color: var(--label-blunder-mark);
	}

	@media (max-width: 760px) {
		section {
			padding: var(--space-4);
		}

		.board-section {
			grid-template-columns: minmax(0, 1fr);
		}

		.board-preview {
			position: static;
			max-width: 320px;
			order: -1;
		}
	}
</style>
