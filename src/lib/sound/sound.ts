import { prefs } from '#lib/prefs.svelte.js';
import { makeNoise, SETS, type SoundName, type Voice } from './synth.js';

/**
 * Plays AirChess's sounds. Browsers only allow audio after the visitor has clicked or pressed a
 * key, so the audio system starts on the first interaction, and a sound asked for before then
 * (an opening puzzle move on page load, say) is skipped rather than saved up for later.
 */
let ac: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let lastMoveAt = -1;

const MOVE_SOUNDS = new Set<SoundName>(['move', 'capture', 'castle', 'promote']);

function context(): AudioContext | null {
	if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return null;
	if (!ac) {
		ac = new AudioContext();
		master = ac.createGain();
		master.connect(ac.destination);
		noiseBuffer = makeNoise(ac);
	}
	return ac;
}

function render(c: AudioContext, name: SoundName) {
	if (!master || !noiseBuffer) return;
	// Squaring the slider value makes the low end of the volume slider feel even.
	master.gain.setValueAtTime(prefs.volume ** 2, c.currentTime);
	if (MOVE_SOUNDS.has(name)) {
		// Holding an arrow key through a game would otherwise pile the taps on top of each other.
		if (c.currentTime - lastMoveAt < 0.045) return;
		lastMoveAt = c.currentTime;
	}
	const voice: Voice = { ac: c, out: master, t: c.currentTime + 0.005, noise: noiseBuffer };
	SETS[prefs.soundSet][name](voice);
}

export function playSound(name: SoundName) {
	if (!prefs.sound || prefs.volume <= 0) return;
	const c = context();
	if (!c) return;
	if (c.state === 'running') {
		render(c, name);
		return;
	}
	const asked = performance.now();
	c.resume()
		.then(() => {
			if (performance.now() - asked < 150) render(c, name);
		})
		.catch(() => {});
}

/** Starts audio on the first click, tap or key press, so the first real sound is not lost. */
export function unlockSound() {
	if (typeof window === 'undefined') return;
	const unlock = () => {
		if (prefs.sound)
			context()
				?.resume()
				.catch(() => {});
		window.removeEventListener('pointerdown', unlock, true);
		window.removeEventListener('keydown', unlock, true);
	};
	window.addEventListener('pointerdown', unlock, true);
	window.addEventListener('keydown', unlock, true);
}
