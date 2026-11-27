/**
 * Cloud shapes are unions of circles plus a flat ellipse base. They are drawn inside
 * a <g opacity> so overlapping circles render as one even shape.
 */
export type Puff = { cx: number; cy: number; r: number };
export type CloudShape = {
	puffs: Puff[];
	base: { cx: number; cy: number; rx: number; ry: number };
};

export const SHAPES: Record<'wide' | 'flat' | 'tall', CloudShape> = {
	wide: {
		puffs: [
			{ cx: 50, cy: 55, r: 28 },
			{ cx: 90, cy: 40, r: 36 },
			{ cx: 135, cy: 48, r: 30 },
			{ cx: 165, cy: 60, r: 20 }
		],
		base: { cx: 105, cy: 66, rx: 80, ry: 15 }
	},
	flat: {
		puffs: [
			{ cx: 40, cy: 40, r: 20 },
			{ cx: 70, cy: 30, r: 26 },
			{ cx: 105, cy: 38, r: 22 },
			{ cx: 126, cy: 46, r: 14 }
		],
		base: { cx: 82, cy: 50, rx: 60, ry: 10 }
	},
	tall: {
		puffs: [
			{ cx: 50, cy: 72, r: 30 },
			{ cx: 86, cy: 46, r: 40 },
			{ cx: 130, cy: 56, r: 34 },
			{ cx: 162, cy: 74, r: 22 }
		],
		base: { cx: 106, cy: 84, rx: 82, ry: 14 }
	}
};

export type PlacedCloud = { shape: keyof typeof SHAPES; x: number; y: number; s: number };

/** One strip is 1600 units wide; each layer draws it twice so the drift loops without a seam. */
export const STRIP = 1600;

export const LAYERS: { name: string; height: number; clouds: PlacedCloud[] }[] = [
	{
		name: 'far',
		height: 220,
		clouds: [
			{ shape: 'flat', x: 80, y: 40, s: 0.6 },
			{ shape: 'wide', x: 520, y: 20, s: 0.5 },
			{ shape: 'tall', x: 980, y: 70, s: 0.45 },
			{ shape: 'flat', x: 1350, y: 30, s: 0.55 }
		]
	},
	{
		name: 'mid',
		height: 260,
		clouds: [
			{ shape: 'wide', x: 200, y: 80, s: 0.9 },
			{ shape: 'tall', x: 880, y: 50, s: 0.8 },
			{ shape: 'flat', x: 1290, y: 130, s: 0.9 }
		]
	},
	{
		name: 'near',
		height: 320,
		clouds: [
			{ shape: 'tall', x: 60, y: 120, s: 1.4 },
			{ shape: 'wide', x: 1000, y: 150, s: 1.3 }
		]
	}
];
