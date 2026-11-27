export type ThemePref = 'device' | 'day' | 'night' | 'clock';
export type Theme = 'day' | 'night';
export type SkyPref = 'full' | 'calm' | 'off';

const THEME_KEY = 'airchess:theme';
const SKY_KEY = 'airchess:sky';

const isBrowser = typeof window !== 'undefined';

/** Same rules as static/theme-init.js, which runs before first paint. */
export function resolveTheme(pref: ThemePref, now = new Date(), prefersDark = false): Theme {
	if (pref === 'day' || pref === 'night') return pref;
	if (pref === 'clock') {
		const h = now.getHours();
		return h >= 7 && h < 19 ? 'day' : 'night';
	}
	return prefersDark ? 'night' : 'day';
}

function readThemePref(): ThemePref {
	if (!isBrowser) return 'device';
	const v = localStorage.getItem(THEME_KEY);
	return v === 'day' || v === 'night' || v === 'clock' ? v : 'device';
}

function readSkyPref(): SkyPref {
	if (!isBrowser) return 'full';
	const v = localStorage.getItem(SKY_KEY);
	if (v === 'full' || v === 'calm' || v === 'off') return v;
	return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'full';
}

class Appearance {
	themePref = $state<ThemePref>(readThemePref());
	skyPref = $state<SkyPref>(readSkyPref());
	theme = $state<Theme>(
		isBrowser && document.documentElement.dataset.theme === 'night' ? 'night' : 'day'
	);

	#dark: MediaQueryList | null = null;

	start() {
		if (!isBrowser || this.#dark) return;
		this.#dark = matchMedia('(prefers-color-scheme: dark)');
		this.#dark.addEventListener('change', () => this.#apply());
		// Follow-the-clock has to notice 07:00 and 19:00 passing.
		setInterval(() => {
			if (this.themePref === 'clock') this.#apply();
		}, 60_000);
		this.#apply();
	}

	setTheme(pref: ThemePref) {
		this.themePref = pref;
		localStorage.setItem(THEME_KEY, pref);
		this.#apply();
	}

	setSky(pref: SkyPref) {
		this.skyPref = pref;
		localStorage.setItem(SKY_KEY, pref);
		this.#apply();
	}

	/** The header switch: flips between Day and Night and remembers the choice. */
	toggle() {
		this.setTheme(this.theme === 'day' ? 'night' : 'day');
	}

	#apply() {
		this.theme = resolveTheme(this.themePref, new Date(), this.#dark?.matches ?? false);
		document.documentElement.dataset.theme = this.theme;
		document.documentElement.dataset.sky = this.skyPref;
	}
}

export const appearance = new Appearance();
