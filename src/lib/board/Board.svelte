<script lang="ts" module>
	export type Promotion = 'q' | 'r' | 'b' | 'n';
</script>

<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { Chessground } from 'chessground';
	import type { Api } from 'chessground/api';
	import type { Color, Dests, Key, Piece } from 'chessground/types';
	import type { DrawShape } from 'chessground/draw';
	import { prefs } from '#lib/prefs.svelte.js';
	import { moveSoundFor } from '#lib/sound/moves.js';
	import { playSound } from '#lib/sound/sound.js';
	import './board.css';

	/**
	 * The playable board, built on Chessground (the board Lichess uses).
	 * In setup mode pieces move freely and onSetupChange reports the new placement.
	 */
	let {
		fen,
		orientation = 'white',
		turnColor = 'white',
		lastMove,
		check = false,
		dests,
		movableColor,
		shapes = [],
		viewOnly = false,
		setup = false,
		spare = null,
		label = 'Chess board',
		coordinates,
		sounds = true,
		onMove,
		onSetupChange,
		onSquare
	}: {
		fen: string;
		orientation?: Color;
		turnColor?: Color;
		lastMove?: Key[];
		check?: boolean;
		dests?: Dests;
		movableColor?: Color | 'both';
		shapes?: DrawShape[];
		viewOnly?: boolean;
		setup?: boolean;
		/** In setup mode: the piece to drop on the next square clicked, or 'trash' to remove. */
		spare?: Piece | 'trash' | null;
		label?: string;
		/** Overrides the coordinates setting (drills hide them). */
		coordinates?: boolean;
		/** Move sounds when the position changes by one move. */
		sounds?: boolean;
		onMove?: (orig: Key, dest: Key, promotion?: Promotion) => void;
		onSetupChange?: (placement: string) => void;
		/** Any square clicked or tapped, for drills that ask the player to find a square. */
		onSquare?: (key: Key) => void;
	} = $props();

	let el: HTMLDivElement;
	let api: Api | undefined;
	let promoting = $state<{ orig: Key; dest: Key; color: Color } | null>(null);

	const BRUSHES = {
		green: { key: 'g', color: '#18866a', opacity: 0.85, lineWidth: 10 },
		blue: { key: 'b', color: '#2f78c4', opacity: 0.8, lineWidth: 10 },
		paleBlue: { key: 'pb', color: '#6e86a3', opacity: 0.55, lineWidth: 8 },
		red: { key: 'r', color: '#c2332c', opacity: 0.85, lineWidth: 10 },
		yellow: { key: 'y', color: '#e0a526', opacity: 0.85, lineWidth: 10 },
		paleGrey: { key: 'pgr', color: '#4a5b73', opacity: 0.35, lineWidth: 12 }
	};

	function handleMove(orig: Key, dest: Key) {
		if (setup) return;
		const piece = api?.state.pieces.get(dest);
		if (piece?.role === 'pawn' && (dest[1] === '8' || dest[1] === '1')) {
			promoting = { orig, dest, color: piece.color };
			return;
		}
		onMove?.(orig, dest);
	}

	function choosePromotion(p: Promotion | null) {
		const pending = promoting;
		promoting = null;
		if (!pending) return;
		if (p) onMove?.(pending.orig, pending.dest, p);
		else api?.set({ fen });
	}

	function handleSelect(key: Key) {
		if (!setup) {
			onSquare?.(key);
			return;
		}
		if (!spare || !api) return;
		if (spare === 'trash') api.setPieces(new Map([[key, undefined]]));
		else api.setPieces(new Map([[key, { ...spare }]]));
		api.selectSquare(null);
		onSetupChange?.(api.getFen());
	}

	function config() {
		return {
			fen,
			orientation,
			turnColor,
			lastMove: setup ? undefined : lastMove,
			check: !setup && check ? turnColor : false,
			viewOnly,
			coordinates: coordinates ?? prefs.coordinates,
			animation: { enabled: true, duration: 180 },
			highlight: { lastMove: true, check: true },
			movable: setup
				? { free: true, color: 'both' as const, showDests: false }
				: { free: false, color: movableColor, dests, showDests: true },
			draggable: { enabled: true, deleteOnDropOff: setup, showGhost: true },
			premovable: { enabled: false },
			selectable: { enabled: true },
			drawable: {
				enabled: true,
				visible: true,
				autoShapes: shapes,
				brushes: BRUSHES
			}
		};
	}

	onMount(() => {
		api = Chessground(el, {
			...config(),
			events: {
				move: handleMove,
				select: handleSelect,
				change: () => {
					if (setup && api) onSetupChange?.(api.getFen());
				}
			}
		});
		const ro = new ResizeObserver(() => api?.redrawAll());
		ro.observe(el);
		return () => ro.disconnect();
	});

	onDestroy(() => api?.destroy());

	// Every board on the site sounds its moves: the player's, the computer's, and stepping
	// through a game. The sound comes from comparing the position before and after.
	let heardFen: string | undefined;

	$effect(() => {
		const c = config();
		api?.set(c);
		api?.setAutoShapes(shapes);
		if (!setup && sounds && heardFen && fen !== heardFen) {
			const s = moveSoundFor(heardFen, fen);
			if (s) {
				playSound(s);
				if (check) playSound('check');
			}
		}
		heardFen = fen;
	});

	const PROMOTIONS: { p: Promotion; role: string; name: string }[] = [
		{ p: 'q', role: 'Q', name: 'Queen' },
		{ p: 'r', role: 'R', name: 'Rook' },
		{ p: 'b', role: 'B', name: 'Bishop' },
		{ p: 'n', role: 'N', name: 'Knight' }
	];
</script>

<div class="board-shell set-{prefs.pieces}">
	<div class="cg" bind:this={el} role="img" aria-label={label}></div>
	{#if promoting}
		<div class="promotion" role="dialog" aria-label="Choose a piece to promote to">
			<p>Promote to</p>
			<div class="choices">
				{#each PROMOTIONS as o (o.p)}
					<button type="button" onclick={() => choosePromotion(o.p)} aria-label={o.name}>
						<img
							src="/pieces/{prefs.pieces}/{promoting.color === 'white' ? 'w' : 'b'}{o.role}.svg"
							alt=""
						/>
					</button>
				{/each}
			</div>
			<button class="btn btn-quiet" type="button" onclick={() => choosePromotion(null)}>
				Cancel
			</button>
		</div>
	{/if}
</div>

<style>
	.board-shell {
		position: relative;
		width: 100%;
		aspect-ratio: 1;
	}

	.cg {
		width: 100%;
		height: 100%;
	}

	.promotion {
		position: absolute;
		inset: 0;
		z-index: 20;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: var(--space-3);
		background: rgb(10 21 48 / 0.6);
		border-radius: var(--radius-board);
		color: #e6edf7;
		font-weight: 600;
	}

	.choices {
		display: flex;
		gap: var(--space-2);
	}

	.choices button {
		width: clamp(52px, 14%, 84px);
		aspect-ratio: 1;
		padding: 4px;
		border: 0;
		border-radius: var(--radius-control);
		background: var(--board-light);
		cursor: pointer;
	}

	.choices button:hover {
		background: var(--surface-hover);
	}

	.choices img {
		width: 100%;
		height: 100%;
	}
</style>
