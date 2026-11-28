<script lang="ts">
	import StaticBoard from '#lib/board/StaticBoard.svelte';
	import ImportBox from '#lib/import/ImportBox.svelte';
	import DailyPuzzle from '#lib/puzzles/DailyPuzzle.svelte';
	import { prefs } from '#lib/prefs.svelte.js';

	// Final position of Morphy's Opera Game (Paris, 1858), after 17.Rd8 mate.
	const OPERA = '1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17';

	/** Everything the site offers, each linked to its page. */
	const PROGRESS: { name: string; href: string }[] = [
		{ name: 'Game review from Chess.com, Lichess or PGN, with retry mode', href: '/review' },
		{ name: 'Analysis board with the Stockfish engine and opening explorer', href: '/analyse' },
		{ name: 'Puzzles and Updraft, the timed puzzle mode', href: '/puzzles' },
		{ name: 'Play the computer, from beginner to full strength', href: '/play' },
		{ name: 'Flight School lessons and Board Vision drills', href: '/learn' },
		{ name: 'Insights across many of your games', href: '/insights' },
		{
			name: 'New games fetched from your Chess.com or Lichess account',
			href: '/settings#accounts'
		},
		{ name: 'Sync between your phone and computer, encrypted', href: '/settings#sync' },
		{ name: 'Day and Night themes, board and piece choices, sounds and backups', href: '/settings' }
	];
</script>

<svelte:head>
	<title>AirChess: free chess game review and analysis</title>
</svelte:head>

<section class="hero">
	<div class="hero-text">
		<h1>See where your game turned.</h1>
		<p class="lede">
			AirChess reviews your chess games for free, with no account. A chess engine runs in your own
			browser, grades every move and explains the mistakes in plain English.
		</p>
		<div class="panel import">
			<ImportBox idPrefix="home-import" />
		</div>
	</div>
	<figure class="hero-board">
		<StaticBoard
			fen={OPERA}
			pieceSet={prefs.pieces}
			coordinates={prefs.coordinates}
			label="Final position of Morphy's Opera Game, 1858: White has just played Rook to d8, checkmate"
		/>
		<figcaption>Morphy's Opera Game, Paris 1858. The final position, after 17.Rd8 mate.</figcaption>
	</figure>
</section>

<section class="panel today" aria-label="Today's puzzle">
	<DailyPuzzle />
</section>

<section class="progress panel" aria-labelledby="progress-title">
	<h2 id="progress-title">What you can do here</h2>
	<p class="muted">All of it is free, needs no account and keeps your data on this device.</p>
	<ul>
		{#each PROGRESS as item (item.name)}
			<li><a href={item.href}>{item.name}</a></li>
		{/each}
	</ul>
</section>

<style>
	.hero {
		display: grid;
		grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
		gap: var(--space-7);
		align-items: center;
		max-width: 1200px;
		margin: 0 auto;
		padding: var(--space-8) var(--space-5) var(--space-7);
	}

	.hero-text {
		display: grid;
		gap: var(--space-4);
		max-width: 36rem;
	}

	h1 {
		font-size: clamp(2.2rem, 1.5rem + 3vw, 3.8rem);
		line-height: 1.05;
		letter-spacing: -0.02em;
	}

	.lede {
		font-size: var(--text-lg);
		max-width: 32rem;
	}

	.import {
		padding: var(--space-4);
	}

	.hero-board {
		margin: 0;
		display: grid;
		gap: var(--space-2);
		width: 100%;
		max-width: 440px;
		justify-self: end;
	}

	.hero-board :global(.board) {
		box-shadow: var(--shadow-float);
	}

	figcaption {
		font-size: var(--text-sm);
	}

	.today {
		max-width: 1000px;
		margin: 0 auto var(--space-6);
		padding: var(--space-5);
	}

	.progress {
		max-width: 760px;
		margin: 0 auto;
		padding: var(--space-5);
		display: grid;
		gap: var(--space-3);
	}

	h2 {
		font-size: var(--text-xl);
	}

	.muted {
		color: var(--text-muted);
	}

	ul {
		list-style: none;
		margin: var(--space-2) 0 0;
		padding: 0;
		display: grid;
	}

	li {
		padding: var(--space-2) 0;
		border-top: 1px solid var(--divider);
	}

	@media (max-width: 860px) {
		.hero {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--space-5);
			padding: var(--space-6) var(--space-4) var(--space-5);
		}

		.hero-board {
			justify-self: start;
			max-width: 420px;
		}

		.progress {
			margin: 0 var(--space-4);
			padding: var(--space-4);
		}
	}
</style>
