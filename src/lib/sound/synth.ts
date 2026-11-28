/**
 * Both sound sets, made in code with the Web Audio API, so there are no sound files to load.
 * AirChess: soft wooden taps, a light breeze for captures, gentle chimes for good moments.
 * Classic: a crisper wooden-board click and plain two-tone notifications.
 */
export type SoundName =
	| 'move'
	| 'capture'
	| 'castle'
	| 'promote'
	| 'check'
	| 'start'
	| 'win'
	| 'lose'
	| 'draw'
	| 'solved'
	| 'wrong'
	| 'star'
	| 'lowTime'
	| 'switch'
	| 'day'
	| 'night'
	| 'brilliant'
	| 'done';

export type SoundSet = 'airchess' | 'classic';

export type Voice = { ac: AudioContext; out: AudioNode; t: number; noise: AudioBuffer };

type ToneOpts = {
	freq: number;
	gain: number;
	decay: number;
	at?: number;
	attack?: number;
	type?: OscillatorType;
	/** Frequency multiplier reached by the end of the note. */
	glide?: number;
	/** Adds a slightly detuned twin, which gives chimes their soft shimmer. */
	shimmer?: boolean;
};

type NoiseOpts = {
	gain: number;
	decay: number;
	filter: BiquadFilterType;
	freq: number;
	at?: number;
	attack?: number;
	q?: number;
	/** Filter frequency reached by the end, for the breeze sweep. */
	sweep?: number;
};

const shift = (v: Voice, by: number): Voice => ({ ...v, t: v.t + by });
/** A few percent of random pitch, so repeated moves do not sound machine-made. */
const vary = (x: number) => x * (0.97 + Math.random() * 0.06);

function envelope(param: AudioParam, t: number, peak: number, attack: number, decay: number) {
	param.setValueAtTime(0.0001, t);
	param.exponentialRampToValueAtTime(peak, t + attack);
	param.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(v: Voice, o: ToneOpts) {
	const t = v.t + (o.at ?? 0);
	const attack = o.attack ?? 0.004;
	const end = t + attack + o.decay;
	const g = v.ac.createGain();
	envelope(g.gain, t, o.shimmer ? o.gain * 0.6 : o.gain, attack, o.decay);
	g.connect(v.out);
	for (const f of o.shimmer ? [o.freq, o.freq * 1.0035] : [o.freq]) {
		const osc = v.ac.createOscillator();
		osc.type = o.type ?? 'sine';
		osc.frequency.setValueAtTime(f, t);
		if (o.glide) osc.frequency.exponentialRampToValueAtTime(f * o.glide, end);
		osc.connect(g);
		osc.start(t);
		osc.stop(end + 0.05);
	}
}

function noise(v: Voice, o: NoiseOpts) {
	const t = v.t + (o.at ?? 0);
	const attack = o.attack ?? 0.002;
	const end = t + attack + o.decay;
	const src = v.ac.createBufferSource();
	src.buffer = v.noise;
	const filter = v.ac.createBiquadFilter();
	filter.type = o.filter;
	filter.Q.value = o.q ?? 1;
	filter.frequency.setValueAtTime(o.freq, t);
	if (o.sweep) filter.frequency.exponentialRampToValueAtTime(o.sweep, end);
	const g = v.ac.createGain();
	envelope(g.gain, t, o.gain, attack, o.decay);
	src.connect(filter).connect(g).connect(v.out);
	src.start(t, Math.random() * 0.5);
	src.stop(end + 0.05);
}

/** One second of white noise, made once and shared by every sound. */
export function makeNoise(ac: AudioContext): AudioBuffer {
	const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
	const data = buf.getChannelData(0);
	for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
	return buf;
}

const HZ = {
	D4: 293.66,
	G4: 392,
	A4: 440,
	B4: 493.88,
	C5: 523.25,
	D5: 587.33,
	E5: 659.25,
	G5: 783.99,
	A5: 880,
	B5: 987.77,
	C6: 1046.5,
	D6: 1174.66,
	E6: 1318.51,
	G6: 1567.98,
	Gs6: 1661.22,
	A6: 1760,
	B6: 1975.53,
	E7: 2637.02
};

type Player = (v: Voice) => void;

// AirChess set ------------------------------------------------------------------------------

function tap(v: Voice, pitch = 330) {
	noise(v, { filter: 'bandpass', freq: vary(1500), q: 1.3, gain: 0.35, decay: 0.045 });
	tone(v, { freq: vary(pitch), gain: 0.45, attack: 0.003, decay: 0.1, glide: 0.85 });
}

function breeze(v: Voice, gain = 0.16, from = 500, to = 2600, length = 0.26) {
	noise(v, {
		filter: 'bandpass',
		freq: from,
		sweep: to,
		q: 0.9,
		gain,
		attack: 0.04,
		decay: length
	});
}

function chimes(v: Voice, notes: number[], step: number, gain: number, decay: number) {
	notes.forEach((freq, i) => tone(v, { freq, at: i * step, gain, decay, shimmer: true }));
}

const airchess: Record<SoundName, Player> = {
	move: (v) => tap(v),
	capture: (v) => {
		noise(v, { filter: 'bandpass', freq: vary(1100), q: 1.1, gain: 0.5, decay: 0.06 });
		tone(v, { freq: vary(250), gain: 0.55, attack: 0.003, decay: 0.14, glide: 0.8 });
		breeze(shift(v, 0.01));
	},
	castle: (v) => {
		tap(v);
		tap(shift(v, 0.09), 290);
	},
	promote: (v) => {
		tap(v);
		chimes(shift(v, 0.05), [HZ.C6, HZ.E6, HZ.G6], 0.06, 0.1, 0.35);
	},
	check: (v) => chimes(shift(v, 0.03), [HZ.B5, HZ.E6], 0.08, 0.1, 0.45),
	start: (v) => {
		breeze(v, 0.1, 400, 1800, 0.45);
		chimes(shift(v, 0.1), [HZ.G5, HZ.C6], 0.12, 0.12, 0.6);
	},
	win: (v) => {
		breeze(v, 0.08, 600, 2400, 0.5);
		chimes(v, [HZ.C5, HZ.E5, HZ.G5, HZ.C6], 0.09, 0.13, 0.9);
	},
	lose: (v) => {
		tone(v, { freq: HZ.G4, gain: 0.16, decay: 0.7 });
		tone(v, { freq: HZ.D4, at: 0.18, gain: 0.16, decay: 0.8 });
	},
	draw: (v) => {
		tone(v, { freq: HZ.A4, gain: 0.1, decay: 0.8 });
		tone(v, { freq: HZ.E5, gain: 0.1, decay: 0.8 });
	},
	solved: (v) => {
		chimes(v, [HZ.E6, HZ.B6], 0.07, 0.11, 0.45);
		tone(v, { freq: HZ.E7, at: 0.14, gain: 0.05, decay: 0.3 });
	},
	wrong: (v) => {
		tone(v, { freq: 200, gain: 0.3, attack: 0.004, decay: 0.16, glide: 0.8 });
		noise(v, { filter: 'lowpass', freq: 450, gain: 0.2, decay: 0.05 });
	},
	star: (v) => {
		tone(v, { freq: HZ.A6, gain: 0.09, decay: 0.35, shimmer: true });
		tone(v, { freq: HZ.A6 * 2, at: 0.02, gain: 0.03, decay: 0.2 });
	},
	lowTime: (v) => {
		tone(v, { freq: 1250, type: 'triangle', gain: 0.12, attack: 0.002, decay: 0.05 });
		tone(v, { freq: 1250, type: 'triangle', at: 0.16, gain: 0.12, attack: 0.002, decay: 0.05 });
	},
	switch: (v) => {
		noise(v, { filter: 'highpass', freq: 2500, gain: 0.18, decay: 0.012 });
		tone(v, { freq: 1600, gain: 0.05, attack: 0.002, decay: 0.03 });
	},
	day: (v) => {
		airchess.switch(v);
		chimes(shift(v, 0.03), [HZ.G5, HZ.D6], 0.08, 0.08, 0.4);
	},
	night: (v) => {
		airchess.switch(v);
		chimes(shift(v, 0.03), [HZ.D6, HZ.G5], 0.09, 0.08, 0.5);
	},
	brilliant: (v) => chimes(v, [HZ.E6, HZ.Gs6, HZ.B6, HZ.E7], 0.05, 0.08, 0.5),
	done: (v) => chimes(v, [HZ.G5, HZ.C6], 0.1, 0.11, 0.55)
};

// Classic set -------------------------------------------------------------------------------

function click(v: Voice, body = 200, level = 1) {
	noise(v, {
		filter: 'bandpass',
		freq: vary(2400),
		q: 2.2,
		gain: 0.55 * level,
		attack: 0.001,
		decay: 0.022
	});
	tone(v, {
		freq: vary(body),
		type: 'triangle',
		gain: 0.5 * level,
		attack: 0.001,
		decay: 0.055,
		glide: 0.7
	});
	tone(v, { freq: vary(body * 4.1), gain: 0.12 * level, attack: 0.001, decay: 0.02 });
}

function notify(v: Voice, notes: number[], step = 0.13, gain = 0.13) {
	notes.forEach((freq, i) =>
		tone(v, { freq, type: 'triangle', at: i * step, gain, attack: 0.005, decay: 0.22 })
	);
}

const classic: Record<SoundName, Player> = {
	move: (v) => click(v),
	capture: (v) => {
		click(v, 160, 1.2);
		click(shift(v, 0.028), 220, 0.6);
	},
	castle: (v) => {
		click(v);
		click(shift(v, 0.1), 180);
	},
	promote: (v) => {
		click(v);
		notify(shift(v, 0.06), [HZ.E5, HZ.A5], 0.08, 0.1);
	},
	check: (v) => notify(shift(v, 0.02), [HZ.A5, HZ.A5], 0.1, 0.1),
	start: (v) => notify(v, [HZ.C5, HZ.G5]),
	win: (v) => notify(v, [HZ.C5, HZ.E5, HZ.G5, HZ.C6], 0.11),
	lose: (v) => notify(v, [HZ.E5, HZ.B4]),
	draw: (v) => notify(v, [HZ.D5, HZ.D5]),
	solved: (v) => notify(v, [HZ.G5, HZ.C6], 0.09),
	wrong: (v) =>
		tone(v, { freq: 196, type: 'triangle', gain: 0.22, attack: 0.004, decay: 0.18, glide: 0.85 }),
	star: (v) => tone(v, { freq: HZ.G6, type: 'triangle', gain: 0.1, decay: 0.12 }),
	lowTime: (v) => {
		tone(v, { freq: 1000, type: 'triangle', gain: 0.12, attack: 0.002, decay: 0.05 });
		tone(v, { freq: 1000, type: 'triangle', at: 0.16, gain: 0.12, attack: 0.002, decay: 0.05 });
	},
	switch: (v) => click(v, 900, 0.45),
	day: (v) => {
		click(v, 900, 0.45);
		tone(v, { freq: HZ.B5, type: 'triangle', at: 0.03, gain: 0.06, decay: 0.08 });
	},
	night: (v) => {
		click(v, 900, 0.45);
		tone(v, { freq: HZ.E5, type: 'triangle', at: 0.03, gain: 0.06, decay: 0.08 });
	},
	brilliant: (v) => notify(v, [HZ.C6, HZ.E6, HZ.G6], 0.07, 0.1),
	done: (v) => notify(v, [HZ.E5, HZ.A5], 0.1)
};

export const SETS: Record<SoundSet, Record<SoundName, Player>> = { airchess, classic };
