import type { MistakeKind } from '#lib/review/explain.js';
import type { GameScan, Phase } from './scan.js';
import type { InstantStats, PlayerGame } from './stats.js';

/**
 * Plain sentences about the patterns in a player's games. A finding is only made when there are
 * enough games behind it, and every number in it is counted from those games.
 */
export type Finding = {
	id: string;
	text: string;
	examples: { game: PlayerGame; ply?: number }[];
};

const pct = (n: number) => `${Math.round(n)}%`;

const KIND_TEXT: Record<MistakeKind, string> = {
	'allowed-mate': 'allowing a checkmate',
	'missed-mate': 'missing a checkmate',
	'missed-chance': 'not punishing an opponent’s mistake',
	'hanging-piece': 'leaving a piece where it can be taken',
	'double-attack': 'walking into a fork or double attack',
	'lost-material': 'losing material to a short tactic',
	other: 'other errors'
};

export function findings(
	stats: InstantStats,
	games: PlayerGame[],
	scans: Map<string, GameScan>
): Finding[] {
	const out: Finding[] = [];
	const newest = (list: PlayerGame[]) =>
		[...list].sort((a, b) => b.game.playedAt - a.game.playedAt);

	// Colour
	const { white, black } = stats;
	if (white.n >= 8 && black.n >= 8 && Math.abs(white.score - black.score) >= 15) {
		const better = white.score > black.score ? 'White' : 'Black';
		out.push({
			id: 'colour',
			text: `You score ${pct(white.score)} with White and ${pct(black.score)} with Black, so you do noticeably better with ${better}.`,
			examples: []
		});
	}

	// Openings
	const enough = stats.openings.filter((o) => o.n >= 4);
	if (enough.length >= 2) {
		const best = [...enough].sort((a, b) => b.score - a.score)[0];
		const worst = [...enough].sort((a, b) => a.score - b.score)[0];
		if (worst.score <= 40) {
			const lost = newest(
				games.filter((g) => g.opening === worst.name && g.colour === worst.colour && g.points === 0)
			);
			out.push({
				id: 'worst-opening',
				text: `Your weakest opening is the ${worst.name} as ${worst.colour === 'white' ? 'White' : 'Black'}: you lost ${worst.losses} of ${worst.n} games with it.`,
				examples: lost.slice(0, 3).map((game) => ({ game }))
			});
		}
		if (best.score >= 60 && best !== worst) {
			out.push({
				id: 'best-opening',
				text: `Your best opening is the ${best.name} as ${best.colour === 'white' ? 'White' : 'Black'}: ${pct(best.score)} from ${best.n} games.`,
				examples: []
			});
		}
	}

	// Clock
	const losses = stats.overall.losses;
	if (stats.clock.lostOnTime >= 3 && stats.clock.lostOnTime >= losses * 0.15) {
		out.push({
			id: 'time',
			text: `You lost ${stats.clock.lostOnTime} of your ${losses} losses on time.`,
			examples: newest(games.filter((g) => g.ending === 'time' && g.points === 0))
				.slice(0, 3)
				.map((game) => ({ game }))
		});
	} else if (
		stats.clock.withClock >= 10 &&
		stats.clock.timeTrouble >= stats.clock.withClock * 0.25
	) {
		out.push({
			id: 'time-trouble',
			text: `In ${stats.clock.timeTrouble} of ${stats.clock.withClock} games you got down to the last tenth of your clock.`,
			examples: []
		});
	}

	// After a loss
	if (stats.afterLoss.n >= 8 && stats.overall.score - stats.afterLoss.score >= 10) {
		out.push({
			id: 'tilt',
			text: `In the game straight after a loss you score ${pct(stats.afterLoss.score)}, compared with ${pct(stats.overall.score)} overall. A short break after a loss may help.`,
			examples: []
		});
	}

	// Engine-based findings, once enough games are scanned.
	const scanned = games.filter((g) => scans.has(g.game.sourceId));
	if (scanned.length >= 10) {
		const errors = scanned.flatMap((g) =>
			scans.get(g.game.sourceId)!.errors.map((e) => ({ ...e, game: g }))
		);
		const blunders = errors.filter((e) => e.label === 'blunder');
		if (blunders.length >= 5) {
			const byPhase = (p: Phase) => blunders.filter((b) => b.phase === p);
			const phases: Phase[] = ['opening', 'middlegame', 'endgame'];
			const top = phases.sort((a, b) => byPhase(b).length - byPhase(a).length)[0];
			const share = byPhase(top).length / blunders.length;
			if (share >= 0.5) {
				out.push({
					id: 'blunder-phase',
					text: `${byPhase(top).length} of your ${blunders.length} blunders came in the ${top}.`,
					examples: byPhase(top)
						.slice(0, 3)
						.map((b) => ({ game: b.game, ply: b.ply }))
				});
			}
		}
		const kinds = errors.filter((e) => e.kind && e.kind !== 'other');
		if (kinds.length >= 4) {
			const counts = new Map<MistakeKind, typeof kinds>();
			for (const e of kinds) counts.set(e.kind!, [...(counts.get(e.kind!) ?? []), e]);
			const [kind, list] = [...counts.entries()].sort((a, b) => b[1].length - a[1].length)[0];
			if (list.length >= 3) {
				out.push({
					id: 'mistake-kind',
					text: `Your most common mistake is ${KIND_TEXT[kind]}: it happened ${list.length} times in ${scanned.length} games.`,
					examples: list.slice(0, 3).map((e) => ({ game: e.game, ply: e.ply }))
				});
			}
		}
		const winning = scanned.filter((g) => scans.get(g.game.sourceId)!.hadWinning);
		if (winning.length >= 5) {
			const won = winning.filter((g) => g.points === 1);
			if (won.length / winning.length < 0.8) {
				out.push({
					id: 'conversion',
					text: `You reached a clearly winning position in ${winning.length} games but won ${won.length} of them.`,
					examples: newest(winning.filter((g) => g.points !== 1))
						.slice(0, 3)
						.map((game) => ({ game }))
				});
			}
		}
	}
	return out.slice(0, 6);
}
