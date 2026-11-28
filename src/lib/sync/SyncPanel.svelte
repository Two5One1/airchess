<script lang="ts">
	import { onMount } from 'svelte';
	import { encode } from 'uqr';
	import { sync, SyncError } from './sync.svelte.js';
	import { formatCode, normaliseCode } from './crypto.js';
	import { timeAgo } from '#lib/time.js';

	let joining = $state(false);
	let typed = $state('');
	let busy = $state(false);
	let message = $state<string | null>(null);
	let showQr = $state(false);
	let copied = $state(false);
	/** A code from a scanned QR code or link, waiting for the player to confirm it. */
	let offered = $state<string | null>(null);
	let deleteDialog: HTMLDialogElement;

	onMount(() => {
		const m = location.hash.match(/sync=([0-9A-Za-z-]+)/);
		if (!m) return;
		// The code is in the part of the link after #, which browsers never send to any server.
		history.replaceState(history.state, '', location.pathname);
		const code = normaliseCode(m[1]);
		if (code && code !== sync.code) offered = code;
		document.getElementById('sync')?.scrollIntoView({ block: 'start' });
	});

	const link = $derived(sync.code ? `${location.origin}/settings#sync=${sync.code}` : '');
	const qr = $derived(link ? encode(link, { ecc: 'M', border: 2 }) : null);
	const qrPath = $derived.by(() => {
		if (!qr) return '';
		let d = '';
		qr.data.forEach((row, y) =>
			row.forEach((on, x) => {
				if (on) d += `M${x} ${y}h1v1h-1z`;
			})
		);
		return d;
	});

	async function run(task: () => Promise<void>) {
		busy = true;
		message = null;
		try {
			await task();
		} catch (e) {
			message = e instanceof SyncError ? e.message : 'Something went wrong. Try again.';
		} finally {
			busy = false;
		}
	}

	const turnOn = () => run(() => sync.turnOn());

	const join = (code: string) =>
		run(async () => {
			await sync.join(code);
			offered = null;
			joining = false;
			typed = '';
		});

	async function copy() {
		if (!sync.code) return;
		try {
			await navigator.clipboard.writeText(formatCode(sync.code));
			copied = true;
			setTimeout(() => (copied = false), 2500);
		} catch {
			message = 'Copying is blocked in this browser. Select the code and copy it instead.';
		}
	}

	const deleteSynced = () =>
		run(async () => {
			await sync.deleteSynced();
			deleteDialog.close();
		});
</script>

<section class="panel" id="sync" aria-labelledby="sync-title">
	<h2 id="sync-title">Sync between devices</h2>

	{#if offered && !sync.enabled}
		<div class="offer">
			<p>
				This link connects this device to the sync code <strong class="code">
					{formatCode(offered)}
				</strong>. Everything on this device will be combined with what is already synced to that
				code.
			</p>
			<p class="hint">
				Only continue if the code came from one of your own devices. Anyone who has a code can read
				everything synced with it.
			</p>
			<div class="actions">
				<button
					class="btn btn-primary"
					type="button"
					disabled={busy}
					onclick={() => join(offered!)}
				>
					{busy ? 'Connecting…' : 'Connect this device'}
				</button>
				<button class="btn btn-quiet" type="button" onclick={() => (offered = null)}>Cancel</button>
			</div>
		</div>
	{:else if offered && sync.code !== offered}
		<p class="error">
			You opened a link for a different sync code, but this device already syncs with another one.
			Turn sync off below first, then open the link again.
		</p>
	{/if}

	{#if !sync.enabled}
		<p>
			Keep your games, reviews and progress the same on your phone and computer. AirChess makes a
			private sync code, and you enter it on your other devices.
		</p>
		<p class="hint">
			Your data is locked with the code before it leaves this device. The sync service stores it but
			cannot read it, and neither can anyone at AirChess.
		</p>
		{#if sync.error}<p class="error" role="alert">{sync.error}</p>{/if}
		<div class="actions">
			<button class="btn btn-primary" type="button" disabled={busy} onclick={turnOn}>
				{busy && !joining ? 'Turning on…' : 'Turn on sync'}
			</button>
			<button
				class="btn btn-quiet"
				type="button"
				aria-expanded={joining}
				onclick={() => (joining = !joining)}
			>
				I have a sync code
			</button>
		</div>
		{#if joining}
			<form
				class="join"
				onsubmit={(e) => {
					e.preventDefault();
					join(typed);
				}}
			>
				<label class="field">
					<span>Sync code</span>
					<input
						bind:value={typed}
						autocomplete="off"
						autocapitalize="characters"
						spellcheck="false"
						placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
					/>
				</label>
				<p class="hint">
					Use a code from one of your own devices. What is on this device will be combined with what
					is synced.
				</p>
				<div class="actions">
					<button class="btn btn-primary" type="submit" disabled={busy || !typed.trim()}>
						{busy ? 'Connecting…' : 'Connect'}
					</button>
				</div>
			</form>
		{/if}
	{:else}
		<p aria-live="polite">
			<strong>Sync is on.</strong>
			{#if sync.busy}
				Syncing…
			{:else if sync.lastSync}
				Last synced {timeAgo(sync.lastSync)}.
			{:else}
				Waiting for the first sync.
			{/if}
		</p>
		{#if sync.error}<p class="error" role="alert">{sync.error}</p>{/if}

		<div class="codebox">
			<span class="label">Your sync code</span>
			<strong class="code">{formatCode(sync.code!)}</strong>
			<div class="actions">
				<button class="btn btn-quiet" type="button" onclick={copy}>
					{copied ? 'Copied' : 'Copy code'}
				</button>
				<button
					class="btn btn-quiet"
					type="button"
					aria-expanded={showQr}
					onclick={() => (showQr = !showQr)}
				>
					{showQr ? 'Hide QR code' : 'Show QR code'}
				</button>
			</div>
		</div>
		<p class="hint">
			On another device, open AirChess, go to Settings and choose I have a sync code. Or scan the QR
			code with that device's camera.
		</p>
		{#if showQr && qr}
			<svg
				class="qr"
				viewBox="0 0 {qr.size} {qr.size}"
				role="img"
				aria-label="QR code that opens AirChess with this sync code"
				shape-rendering="crispEdges"
			>
				<rect width={qr.size} height={qr.size} fill="#ffffff" />
				<path d={qrPath} fill="#0a1530" />
			</svg>
		{/if}
		<p class="hint">
			Keep the code private: anyone who has it can read your synced data. If you lose the code and
			every device that has it, the synced copy cannot be recovered. The data on each device stays
			either way.
		</p>

		<div class="actions">
			<button
				class="btn btn-primary"
				type="button"
				disabled={sync.busy}
				onclick={() => sync.syncNow()}
			>
				Sync now
			</button>
			<button class="btn btn-quiet" type="button" onclick={() => sync.turnOff()}>
				Turn off on this device
			</button>
			<button class="btn btn-quiet" type="button" onclick={() => deleteDialog.showModal()}>
				Delete the synced copy…
			</button>
		</div>
	{/if}
	{#if message}<p class="error" role="alert">{message}</p>{/if}
</section>

<dialog bind:this={deleteDialog} aria-labelledby="delete-sync-title">
	<h2 id="delete-sync-title">Delete the synced copy?</h2>
	<p>
		This deletes everything synced to this code from the sync service. Every device that uses the
		code stops syncing. The data on each device is not touched. This cannot be undone.
	</p>
	<div class="actions">
		<button class="btn btn-danger" type="button" disabled={busy} onclick={deleteSynced}>
			{busy ? 'Deleting…' : 'Delete synced copy'}
		</button>
		<button class="btn btn-quiet" type="button" onclick={() => deleteDialog.close()}>Cancel</button>
	</div>
</dialog>

<style>
	section {
		padding: var(--space-5);
		display: grid;
		gap: var(--space-3);
		align-content: start;
	}

	h2 {
		font-size: var(--text-xl);
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.offer {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
	}

	.join {
		display: grid;
		gap: var(--space-2);
		max-width: 28rem;
	}

	.field {
		display: grid;
		gap: var(--space-1);
		font-weight: 500;
	}

	.field input {
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border: 1px solid var(--control-border);
		border-radius: var(--radius-control);
		background: var(--surface-1);
		color: var(--text);
		font: inherit;
		font-weight: 400;
		letter-spacing: 0.04em;
	}

	.codebox {
		display: grid;
		gap: var(--space-2);
		justify-items: start;
	}

	.label {
		font-weight: 500;
	}

	.code {
		font-size: var(--text-lg);
		font-weight: 600;
		letter-spacing: 0.06em;
		font-variant-numeric: tabular-nums;
		word-break: break-all;
	}

	.qr {
		width: min(220px, 100%);
		height: auto;
		border-radius: var(--radius-control);
	}

	.error {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		box-shadow: inset 3px 0 0 var(--label-blunder);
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
	}
</style>
