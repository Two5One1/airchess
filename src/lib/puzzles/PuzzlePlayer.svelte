<script lang="ts">
	import { onDestroy } from 'svelte';
	import { chessgroundDests, chessgroundMove } from 'chessops/compat';
	import { makeFen } from 'chessops/fen';
	import { parseUci } from 'chessops/util';
	import type { Key } from 'chessground/types';
	import type { DrawShape } from 'chessground/draw';
	import Board, { type Promotion } from '#lib/board/Board.svelte';
	import { playLine, positionFromFen } from '#lib/chess/material.js';
	import { toEngineUci } from '#lib/review/build.js';
	import { playSound } from '#lib/sound/sound.js';
	import type { Puzzle } from './data.js';

	/**
	 * Plays one puzzle. The opponent's move is shown first, then the player finds the solution.
	 * Any move that gives checkmate is accepted, as Lichess does.
	 */
	let {
		puzzle,
		onDone,
		label = 'Puzzle board'
	}: {
		puzzle: Puzzle;
		/** solved is false as soon as one wrong move is played. */
		onDone: (solved: boolean) => void;
		label?: string;
	} = $props();

	let step = $state(0);
	let fen = $state('');
	let lastUci = $state<string | null>(null);
	let status = $state<'opponent' | 'yours' | 'right' | 'wrong' | 'solved' | 'shown'>('opponent');
	let failed = $state(false);
	let timers: ReturnType<typeof setTimeout>[] = [];

	const pos = $derived(fen ? positionFromFen(fen) : null);
	const solverColor = $derived(positionFromFen(puzzle.fen).turn === 'white' ? 'black' : 'white');
	const lastMove = $derived.by(() => {
		const m = lastUci ? parseUci(lastUci) : undefined;
		return m ? (chessgroundMove(m) as Key[]) : undefined;
	});
	const shapes = $derived.by((): DrawShape[] => {
		if (status !== 'shown' && status !== 'wrong') return [];
		const next = puzzle.moves[step];
		return next
			? [{ orig: next.slice(0, 2) as Key, dest: next.slice(2, 4) as Key, brush: 'green' }]
			: [];
	});

	function later(fn: () => void, ms: number) {
		timers.push(setTimeout(fn, ms));
	}

	function apply(uci: string) {
		const next = playLine(positionFromFen(fen), [uci])[0];
		if (!next) return false;
		fen = makeFen(next.toSetup());
		lastUci = uci;
		step++;
		return true;
	}

	function start() {
		timers.forEach(clearTimeout);
		timers = [];
		step = 0;
		failed = false;
		fen = puzzle.fen;
		lastUci = null;
		status = 'opponent';
		later(() => {
			apply(puzzle.moves[0]);
			status = 'yours';
		}, 600);
	}

	$effect(() => {
		void puzzle.id;
		start();
	});

	onDestroy(() => timers.forEach(clearTimeout));

	function onMove(orig: Key, dest: Key, promotion?: Promotion) {
		if (status !== 'yours' || !pos) return;
		const uci = orig + dest + (promotion ?? '');
		const expected = puzzle.moves[step];
		const asEngine = toEngineUci(fen, uci);
		const after = playLine(positionFromFen(fen), [uci])[0];
		const mates = after?.isCheckmate() ?? false;

		if (asEngine === expected || uci === expected || mates) {
			apply(mates ? uci : expected);
			if (step >= puzzle.moves.length || mates) {
				status = 'solved';
				if (!failed) playSound('solved');
				onDone(!failed);
				return;
			}
			status = 'right';
			later(() => {
				apply(puzzle.moves[step]);
				status = 'yours';
			}, 450);
		} else {
			// Show the wrong move briefly, then put the position back.
			const before = fen;
			if (after) {
				fen = makeFen(after.toSetup());
				lastUci = uci;
			}
			playSound('wrong');
			if (!failed) {
				failed = true;
				onDone(false);
			}
			status = 'wrong';
			later(() => {
				fen = before;
				lastUci = puzzle.moves[step - 1];
			}, 700);
		}
	}

	/** Plays the rest of the solution on the board. */
	export function showSolution() {
		timers.forEach(clearTimeout);
		status = 'shown';
		const playNext = () => {
			if (step >= puzzle.moves.length) return;
			apply(puzzle.moves[step]);
			later(playNext, 700);
		};
		later(playNext, 300);
	}

	export function retry() {
		start();
	}

	export function current() {
		return { status, failed, fen };
	}
</script>

{#if pos}
	<!-- data-puzzle lets a player report a puzzle by its Lichess id. -->
	<div data-puzzle={puzzle.id} data-status={status} hidden></div>
	<Board
		{fen}
		orientation={solverColor}
		turnColor={pos.turn}
		{lastMove}
		check={pos.isCheck()}
		dests={status === 'yours' ? chessgroundDests(pos) : new Map()}
		movableColor={status === 'yours' ? solverColor : undefined}
		{shapes}
		{label}
		{onMove}
	/>
{/if}
<p class="visually-hidden" aria-live="polite">
	{#if status === 'yours'}Your move, playing {solverColor}.{:else if status === 'right'}Correct.{:else if status === 'wrong'}Not
		the right move.{:else if status === 'solved'}Solved.{/if}
</p>
