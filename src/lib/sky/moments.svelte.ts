/**
 * Moments are the short sky reactions to game events (plan section 4.6).
 * Any screen calls sky.play('brilliant') and the sky layer animates once.
 * With the sky set to Calm or Off, or reduced motion on, play() does nothing.
 */
export type Moment = 'part' | 'brilliant' | 'great' | 'blunder' | 'clear';

class SkyState {
	current = $state<{ name: Moment; id: number } | null>(null);
	/** Updraft: each solve lifts the sky one step. */
	altitude = $state(0);
	#id = 0;

	play(name: Moment) {
		if (typeof document === 'undefined') return;
		if (document.documentElement.dataset.sky !== 'full') return;
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		this.current = { name, id: ++this.#id };
	}

	done(id: number) {
		if (this.current?.id === id) this.current = null;
	}
}

export const sky = new SkyState();

/** Small deterministic random generator so the stars sit in the same place on every visit. */
export function seeded(seed: number) {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
