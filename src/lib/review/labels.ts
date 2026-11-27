export type MoveLabel =
	| 'brilliant'
	| 'great'
	| 'best'
	| 'excellent'
	| 'good'
	| 'book'
	| 'inaccuracy'
	| 'mistake'
	| 'miss'
	| 'blunder'
	| 'forced';

export type LabelInfo = {
	id: MoveLabel;
	name: string;
	/** Standard annotation glyph, when the label has one. */
	glyph: string | null;
	/** PGN numeric annotation glyph, used when exporting. */
	nag: number | null;
	/** The weather its icon shows. Good moves are clear skies; bad moves get stormier. */
	weather: string;
};

export const LABELS: Record<MoveLabel, LabelInfo> = {
	brilliant: {
		id: 'brilliant',
		name: 'Brilliant',
		glyph: '!!',
		nag: 3,
		weather: 'Sun breaking through'
	},
	great: { id: 'great', name: 'Great', glyph: '!', nag: 1, weather: 'Sunbeam' },
	best: { id: 'best', name: 'Best', glyph: null, nag: null, weather: 'Clear sky' },
	excellent: {
		id: 'excellent',
		name: 'Excellent',
		glyph: null,
		nag: null,
		weather: 'Clear, one small cloud'
	},
	good: { id: 'good', name: 'Good', glyph: null, nag: null, weather: 'Fair-weather cloud' },
	book: { id: 'book', name: 'Book', glyph: null, nag: null, weather: 'Opening book' },
	inaccuracy: { id: 'inaccuracy', name: 'Inaccuracy', glyph: '?!', nag: 6, weather: 'Haze' },
	mistake: { id: 'mistake', name: 'Mistake', glyph: '?', nag: 2, weather: 'Rain' },
	miss: {
		id: 'miss',
		name: 'Miss',
		glyph: null,
		nag: null,
		weather: 'A gust blew the chance past'
	},
	blunder: { id: 'blunder', name: 'Blunder', glyph: '??', nag: 4, weather: 'Thunderstorm' },
	forced: { id: 'forced', name: 'Forced', glyph: null, nag: null, weather: 'Only move' }
};

/** Display order for summaries: best news first, storms last. */
export const LABEL_ORDER: MoveLabel[] = [
	'brilliant',
	'great',
	'best',
	'excellent',
	'good',
	'book',
	'inaccuracy',
	'mistake',
	'miss',
	'blunder'
];
