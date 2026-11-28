<script lang="ts">
	import { onMount } from 'svelte';
	import { autosync } from './autosync.svelte.js';
	import AccountStatus from './AccountStatus.svelte';
	import { checkUsername, ImportError } from '#lib/import/remote.js';

	let chesscom = $state('');
	let lichess = $state('');
	let autoReview = $state(true);
	let formError = $state<string | null>(null);

	onMount(async () => {
		await autosync.load();
		chesscom = autosync.linked.chesscom ?? '';
		lichess = autosync.linked.lichess ?? '';
		autoReview = autosync.linked.autoReview;
	});

	async function save(e: SubmitEvent) {
		e.preventDefault();
		formError = null;
		try {
			await autosync.setLinked({
				chesscom: chesscom.trim() ? checkUsername(chesscom) : undefined,
				lichess: lichess.trim() ? checkUsername(lichess) : undefined,
				autoReview
			});
		} catch (err) {
			formError = err instanceof ImportError ? err.message : 'Your accounts could not be saved.';
			return;
		}
		await autosync.check(true);
	}
</script>

<section class="panel" id="accounts" aria-labelledby="accounts-title">
	<h2 id="accounts-title">Your chess accounts</h2>
	<p>
		Add your usernames and AirChess fetches your new games every time you open it. They appear in
		<a href="/games">My games</a>. Only public games are read, and no password is needed.
	</p>
	<form onsubmit={save}>
		<div class="fields">
			<label class="field">
				<span>Chess.com username</span>
				<input
					bind:value={chesscom}
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					maxlength="30"
				/>
			</label>
			<label class="field">
				<span>Lichess username</span>
				<input
					bind:value={lichess}
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					maxlength="30"
				/>
			</label>
		</div>
		<label class="option">
			<input type="checkbox" bind:checked={autoReview} />
			<span>
				<strong>Review new games automatically</strong>
				<span class="hint">
					Up to 5 new games each time, reviewed in the background while AirChess is open. Reviews
					pause on pages that use the engine, and phones use the Quick depth to save battery.
				</span>
			</span>
		</label>
		<div class="actions">
			<button class="btn btn-primary" type="submit" disabled={autosync.checking}>
				{autosync.checking ? 'Checking…' : 'Save and check for games'}
			</button>
		</div>
	</form>
	{#if formError}<p class="error" role="alert">{formError}</p>{/if}
	<AccountStatus />
</section>

<style>
	section {
		padding: var(--space-5);
		display: grid;
		gap: var(--space-4);
		align-content: start;
	}

	h2 {
		font-size: var(--text-xl);
	}

	form {
		display: grid;
		gap: var(--space-3);
	}

	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: var(--space-3);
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
	}

	.option {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-control);
		cursor: pointer;
	}

	.option input {
		flex: none;
		width: 20px;
		height: 20px;
		margin: 2px 0 0;
		accent-color: var(--action);
	}

	.option > span {
		display: grid;
	}

	.option strong {
		font-weight: 500;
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

	.error {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		box-shadow: inset 3px 0 0 var(--label-blunder);
	}

	@media (max-width: 760px) {
		section {
			padding: var(--space-4);
		}
	}
</style>
