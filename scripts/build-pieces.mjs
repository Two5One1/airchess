// Writes the AirChess piece set to static/pieces/airchess/ from one set of shapes,
// so the white and black pieces can never drift apart. Run: node scripts/build-pieces.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'static', 'pieces', 'airchess');
mkdirSync(out, { recursive: true });

const COLOURS = {
	w: { fill: '#ffffff', stroke: '#13243d', detail: '#13243d' },
	b: { fill: '#1b2a50', stroke: '#0a1530', detail: '#c9d6ea' }
};

const base =
	'M12.5 35.5h20a3 3 0 0 1 3 3a1.5 1.5 0 0 1-1.5 1.5h-23a1.5 1.5 0 0 1-1.5-1.5a3 3 0 0 1 3-3z';
const skirt = 'M14.5 35.5C15.2 31.5 16.6 29.3 17.6 28h9.8c1 1.3 2.4 3.5 3.1 7.5z';
const royalCollar = 'M15.6 25.5h13.8a1.4 1.4 0 0 1 0 2.8H15.6a1.4 1.4 0 0 1 0-2.8z';

// Each piece is a list of parts drawn bottom to top.
// 'solid' parts are filled and outlined; 'line' parts are detail strokes only.
const PIECES = {
	P: [
		{ d: 'M16 35.5C16 29.5 18.6 26 20.3 23.6h4.4C26.4 26 29 29.5 29 35.5z' },
		{ d: 'M17.6 20.8h9.8a1.6 1.6 0 0 1 0 3.2h-9.8a1.6 1.6 0 0 1 0-3.2z' },
		{ circle: [22.5, 15.2, 5.6] }
	],
	R: [
		{ d: 'M15.5 35.5l1-16h12l1 16z' },
		{ d: 'M14.5 17h16a1.5 1.5 0 0 1 0 3h-16a1.5 1.5 0 0 1 0-3z' },
		{ d: 'M13.5 9.5h3.6v2.6h3.4V9.5h4v2.6h3.4V9.5h3.6V17h-18z' },
		{ line: 'M17.2 31.5h10.6' }
	],
	B: [
		{ d: 'M16 35.5c.5-4 2-6.3 3-8h7c1 1.7 2.5 4 3 8z' },
		{ d: 'M16.8 25h11.4a1.4 1.4 0 0 1 0 2.8H16.8a1.4 1.4 0 0 1 0-2.8z' },
		{ d: 'M22.5 9.8C17.2 13.2 15.6 18.6 17.6 25h9.8c2-6.4.4-11.8-4.9-15.2z' },
		{ circle: [22.5, 7.6, 2.2] },
		{ line: 'M25.2 14.2l-4 5.2' }
	],
	N: [
		{
			d: 'M15 35.5c0-5 2-8.1 5.2-10.5-2.6.4-5.2.9-7.2.2-2.4-.8-4-2.6-3.6-4.8.3-1.8 1.8-3.2 3.7-4.8 2.1-1.8 3.8-3.6 5.2-5.8l.3-3.4c1.6.6 2.9 1.6 3.7 2.9 5.5.5 10.3 4.5 11.2 10.7.8 5.6-.1 10.6-1.9 15.5z'
		},
		{
			line: 'M23.4 12.6c2.3 0 3.9 1.3 4.3 3.3 1.8.8 2.6 2.4 2.2 4.3 1.4 1.1 1.8 2.8 1.2 4.5 1 1.4 1 3 .2 4.5'
		},
		{ dot: [16.4, 14.6, 1.1] },
		{ dot: [11.4, 20.6, 0.7] }
	],
	Q: [
		{ d: skirt },
		{ d: royalCollar },
		{
			d: 'M11.5 13.5l4.3 12h13.4l4.3-12-3.1 6.7-2.2-9.2-3 8.6-2.7-10.1-2.7 10.1-3-8.6-2.2 9.2z'
		},
		{ circle: [11.5, 12.3, 2] },
		{ circle: [16.8, 9.8, 2] },
		{ circle: [22.5, 8.2, 2.1] },
		{ circle: [28.2, 9.8, 2] },
		{ circle: [33.5, 12.3, 2] }
	],
	K: [
		{ d: skirt },
		{ d: royalCollar },
		{ d: 'M22.5 13.6c-8 0-10.9 5.9-7.9 11.9h15.8c3-6 .1-11.9-7.9-11.9z' },
		{ d: 'M21.2 4.5h2.6v3h3v2.6h-3v3.8h-2.6v-3.8h-3V7.5h3z' },
		{ line: 'M15.6 21c4-1.4 9.8-1.4 13.8 0' }
	]
};

function svg(colour, parts) {
	const c = COLOURS[colour];
	const solid = `fill="${c.fill}" stroke="${c.stroke}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"`;
	const body = [`<path d="${base}" ${solid}/>`]
		.concat(
			parts.map((p) => {
				if (p.d) return `<path d="${p.d}" ${solid}/>`;
				if (p.circle) {
					const [cx, cy, r] = p.circle;
					return `<circle cx="${cx}" cy="${cy}" r="${r}" ${solid}/>`;
				}
				if (p.line)
					return `<path d="${p.line}" fill="none" stroke="${c.detail}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`;
				if (p.dot) {
					const [cx, cy, r] = p.dot;
					return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c.detail}"/>`;
				}
				throw new Error('unknown part');
			})
		)
		.join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">${body}</svg>\n`;
}

for (const colour of ['w', 'b']) {
	for (const [role, parts] of Object.entries(PIECES)) {
		writeFileSync(join(out, `${colour}${role}.svg`), svg(colour, parts));
	}
}
console.log('Wrote 12 pieces to', out);
