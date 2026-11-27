import { LABELS, type MoveLabel } from './labels.js';

/**
 * The label badge drawn in the top-right corner of the square a move landed on.
 * Chessground places this SVG in a 100 x 100 box over the square. Colours come from the theme.
 */
export function boardBadgeSvg(label: MoveLabel): string {
	const info = LABELS[label];
	const fill = `var(--label-${label})`;
	const mark = `var(--label-${label}-mark)`;
	const ring = `var(--label-${label}-ring, ${fill})`;
	let inner: string;
	if (info.glyph) {
		const size = info.glyph.length > 1 ? 17 : 21;
		inner = `<text x="80" y="20" text-anchor="middle" dominant-baseline="central" font-family="Rubik, sans-serif" font-weight="700" font-size="${size}" fill="${mark}">${info.glyph}</text>`;
	} else if (label === 'book') {
		inner = `<path d="M80 13c-3-2-7-2.6-11-2v15c4-.6 8 0 11 2 3-2 7-2.6 11-2V11c-4-.6-8 0-11 2zM80 13v15" fill="none" stroke="${mark}" stroke-width="2.4" stroke-linejoin="round"/>`;
	} else if (label === 'miss') {
		inner = `<path d="M73 13l14 14M87 13L73 27" stroke="${mark}" stroke-width="3.4" stroke-linecap="round"/>`;
	} else if (label === 'forced') {
		inner = `<path d="M71 20h16M82 14l6 6-6 6" fill="none" stroke="${mark}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
	} else {
		inner = `<path d="M72.5 20.5l5 5 10-11" fill="none" stroke="${mark}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`;
	}
	return `<g><circle cx="80" cy="20" r="16" fill="${fill}" stroke="${ring}" stroke-width="2.5"/>${inner}</g>`;
}
