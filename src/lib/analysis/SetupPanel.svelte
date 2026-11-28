<script lang="ts" module>
	export const START_PLACEMENT = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
</script>

<script lang="ts">
	import type { Piece } from 'chessground/types';
	import { prefs } from '#lib/prefs.svelte.js';
	import { playSound } from '#lib/sound/sound.js';
	import { GameTree, TreeError } from '#lib/chess/tree.js';

	let {
		placement = $bindable(),
		spare = $bindable(null),
		onDone,
		onCancel
	}: {
		placement: string;
		spare?: Piece | 'trash' | null;
		onDone: (tree: GameTree) => void;
		onCancel: () => void;
	} = $props();

	let turn = $state<'w' | 'b'>('w');
	let castling = $state({ K: true, Q: true, k: true, q: true });
	let error = $state<string | null>(null);
	let fenInput = $state('');

	const ROLES = [
		['king', 'K'],
		['queen', 'Q'],
		['rook', 'R'],
		['bishop', 'B'],
		['knight', 'N'],
		['pawn', 'P']
	] as const;

	const castlingText = $derived(
		(['K', 'Q', 'k', 'q'] as const).filter((c) => castling[c]).join('') || '-'
	);
	const fen = $derived(`${placement} ${turn} ${castlingText} - 0 1`);

	$effect(() => {
		fenInput = fen;
		// Any change to the position clears an earlier "not legal" message.
		error = null;
	});

	function pick(p: Piece | 'trash' | null) {
		spare =
			spare &&
			p &&
			typeof spare === 'object' &&
			typeof p === 'object' &&
			spare.role === p.role &&
			spare.color === p.color
				? null
				: p;
	}

	function isPicked(color: 'white' | 'black', role: string) {
		return spare !== null && spare !== 'trash' && spare.color === color && spare.role === role;
	}

	function applyFen() {
		const parts = fenInput.trim().split(/\s+/);
		if (!/^([pnbrqkPNBRQK1-8]+\/){7}[pnbrqkPNBRQK1-8]+$/.test(parts[0] ?? '')) {
			error = 'That FEN could not be read.';
			return;
		}
		placement = parts[0];
		turn = parts[1] === 'b' ? 'b' : 'w';
		const c = parts[2] ?? '-';
		castling = { K: c.includes('K'), Q: c.includes('Q'), k: c.includes('k'), q: c.includes('q') };
		error = null;
	}

	function done() {
		try {
			onDone(GameTree.fromFen(fen));
		} catch (e) {
			error = e instanceof TreeError ? e.message : 'This position is not legal.';
		}
	}
</script>

<section class="setup" aria-label="Set up a position">
	<h2>Set up a position</h2>
	<p class="hint">
		Pick a piece, then tap squares to place it. Drag pieces to move them, or off the board to remove
		them.
	</p>

	<div class="palette" role="group" aria-label="Pieces to place">
		{#each ['white', 'black'] as const as color (color)}
			<div class="row">
				{#each ROLES as [role, letter] (role)}
					<button
						type="button"
						class="spare"
						class:picked={isPicked(color, role)}
						aria-pressed={isPicked(color, role)}
						aria-label="{color === 'white' ? 'White' : 'Black'} {role}"
						onclick={() => pick({ color, role })}
					>
						<img src="/pieces/{prefs.pieces}/{color === 'white' ? 'w' : 'b'}{letter}.svg" alt="" />
					</button>
				{/each}
			</div>
		{/each}
		<div class="tools">
			<button
				type="button"
				class="btn btn-quiet"
				aria-pressed={spare === 'trash'}
				class:picked={spare === 'trash'}
				onclick={() => pick('trash')}
			>
				Remove pieces
			</button>
			<button
				type="button"
				class="btn btn-quiet"
				aria-pressed={spare === null}
				class:picked={spare === null}
				onclick={() => (spare = null)}
			>
				Move pieces
			</button>
		</div>
	</div>

	<fieldset>
		<legend>Side to move</legend>
		<label class="opt"><input type="radio" bind:group={turn} value="w" /> White</label>
		<label class="opt"><input type="radio" bind:group={turn} value="b" /> Black</label>
	</fieldset>

	<fieldset>
		<legend>Castling still allowed</legend>
		<label class="opt">
			<input type="checkbox" bind:checked={castling.K} onchange={() => playSound('switch')} /> White kingside
		</label>
		<label class="opt">
			<input type="checkbox" bind:checked={castling.Q} onchange={() => playSound('switch')} /> White queenside
		</label>
		<label class="opt">
			<input type="checkbox" bind:checked={castling.k} onchange={() => playSound('switch')} /> Black kingside
		</label>
		<label class="opt">
			<input type="checkbox" bind:checked={castling.q} onchange={() => playSound('switch')} /> Black queenside
		</label>
	</fieldset>

	<div class="quick">
		<button type="button" class="btn btn-quiet" onclick={() => (placement = START_PLACEMENT)}>
			Starting position
		</button>
		<button type="button" class="btn btn-quiet" onclick={() => (placement = '8/8/8/8/8/8/8/8')}>
			Empty board
		</button>
	</div>

	<label class="fen">
		<span>FEN</span>
		<input
			type="text"
			bind:value={fenInput}
			spellcheck="false"
			autocomplete="off"
			onchange={applyFen}
		/>
	</label>

	{#if error}<p class="error" role="alert">{error}</p>{/if}

	<div class="actions">
		<button type="button" class="btn btn-primary" onclick={done}>Analyse this position</button>
		<button type="button" class="btn btn-quiet" onclick={onCancel}>Cancel</button>
	</div>
</section>

<style>
	.setup {
		display: grid;
		gap: var(--space-3);
	}

	h2 {
		font-size: var(--text-lg);
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.palette {
		display: grid;
		gap: var(--space-1);
	}

	.row {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 52px));
		gap: 4px;
	}

	.spare {
		aspect-ratio: 1;
		min-height: var(--tap);
		padding: 3px;
		border: 0;
		border-radius: 6px;
		background: var(--board-light);
		cursor: pointer;
	}

	.spare img {
		width: 100%;
		height: 100%;
	}

	.spare.picked,
	.btn.picked {
		box-shadow:
			0 0 0 2px var(--surface-1),
			0 0 0 4px var(--action);
	}

	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-2);
	}

	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-4);
	}

	legend {
		font-weight: 600;
		font-size: var(--text-sm);
		margin-bottom: var(--space-1);
	}

	.opt {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 40px;
		font-size: var(--text-sm);
		cursor: pointer;
	}

	.opt input {
		width: 18px;
		height: 18px;
		margin: 0;
		accent-color: var(--action);
	}

	.quick,
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.fen {
		display: grid;
		gap: var(--space-1);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	/* Monospace here is functional: FEN strings are checked character by character. */
	.fen input {
		font-family: ui-monospace, Consolas, monospace;
		font-size: var(--text-sm);
		font-weight: 400;
		width: 100%;
	}

	.error {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		box-shadow: inset 3px 0 0 var(--label-blunder);
		font-size: var(--text-sm);
	}
</style>
