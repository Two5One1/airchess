// Runs before the page paints so Day or Night, the sky setting and the board colours
// are set without a flash. Keep in step with src/lib/appearance.svelte.ts and prefs.svelte.ts.
(function () {
	var d = document.documentElement;
	try {
		var pref = localStorage.getItem('airchess:theme') || 'device';
		var theme;
		if (pref === 'day' || pref === 'night') {
			theme = pref;
		} else if (pref === 'clock') {
			var h = new Date().getHours();
			theme = h >= 7 && h < 19 ? 'day' : 'night';
		} else {
			theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day';
		}
		d.dataset.theme = theme;
		var sky = localStorage.getItem('airchess:sky');
		if (sky !== 'full' && sky !== 'calm' && sky !== 'off') {
			sky = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'full';
		}
		d.dataset.sky = sky;
		var prefs = JSON.parse(localStorage.getItem('airchess:prefs') || '{}');
		d.dataset.board = typeof prefs.board === 'string' ? prefs.board : 'sky';
	} catch (e) {
		d.dataset.theme = 'day';
		d.dataset.sky = 'calm';
		d.dataset.board = 'sky';
	}
})();
