<script lang="ts">
	/**
	 * A non-interactive board for showing a position (home page, design board, thumbnails).
	 * The playable board arrives with Chessground in Phase 2.
	 */
	let {
		fen,
		pieceSet = 'airchess',
		coordinates = false,
		label = 'Chess position'
	}: { fen: string; pieceSet?: string; coordinates?: boolean; label?: string } = $props();

	const FILES = 'abcdefgh';

	const squares = $derived.by(() => {
		const rows = fen.split(' ')[0].split('/');
		const out: { piece: string | null; dark: boolean; file: number; rank: number }[] = [];
		rows.forEach((row, r) => {
			let file = 0;
			for (const ch of row) {
				if (/\d/.test(ch)) {
					for (let k = 0; k < Number(ch); k++) {
						out.push({ piece: null, dark: (r + file) % 2 === 1, file, rank: 8 - r });
						file++;
					}
				} else {
					const colour = ch === ch.toUpperCase() ? 'w' : 'b';
					out.push({
						piece: colour + ch.toUpperCase(),
						dark: (r + file) % 2 === 1,
						file,
						rank: 8 - r
					});
					file++;
				}
			}
		});
		return out;
	});
</script>

<div class="board" role="img" aria-label={label}>
	{#each squares as sq, i (i)}
		<div class="sq" class:dark={sq.dark}>
			{#if sq.piece}
				<img src="/pieces/{pieceSet}/{sq.piece}.svg" alt="" draggable="false" />
			{/if}
			{#if coordinates && sq.file === 0}
				<span class="rank" aria-hidden="true">{sq.rank}</span>
			{/if}
			{#if coordinates && sq.rank === 1}
				<span class="file" aria-hidden="true">{FILES[sq.file]}</span>
			{/if}
		</div>
	{/each}
</div>

<style>
	.board {
		display: grid;
		grid-template-columns: repeat(8, 1fr);
		aspect-ratio: 1;
		width: 100%;
		overflow: hidden;
		border-radius: var(--radius-board);
		container-type: inline-size;
	}

	.sq {
		position: relative;
		background: var(--board-light);
		color: var(--board-dark);
		aspect-ratio: 1;
	}

	.sq.dark {
		background: var(--board-dark);
		color: var(--board-light);
	}

	img {
		position: relative;
		width: 100%;
		height: 100%;
	}

	.rank,
	.file {
		position: absolute;
		font-size: clamp(8px, 2.6cqi, 13px);
		font-weight: 600;
		line-height: 1;
	}

	.rank {
		top: 3px;
		left: 3px;
	}

	.file {
		right: 3px;
		bottom: 2px;
	}
</style>
