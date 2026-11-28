<script lang="ts">
	import Prose from '#lib/layout/Prose.svelte';
	import { SOURCE_URL } from '#lib/layout/nav.js';
</script>

<svelte:head>
	<title>About · AirChess</title>
</svelte:head>

<Prose title="About AirChess">
	<p>
		AirChess is a free chess website for reviewing and analysing your games. There is no account to
		make and nothing to pay. The chess engine runs in your own browser, and everything you do is
		saved on your device.
	</p>
	<h2>How it stays free</h2>
	<p>
		AirChess has no servers doing the chess work. The site is a set of files hosted by Cloudflare,
		and your own computer or phone does the analysis. The only server code is the optional sync
		service, which stores encrypted data. That keeps running costs close to nothing, so there are no
		adverts, no premium tier and no daily limits.
	</p>
	<h2>What is here</h2>
	<p>
		Game review, an analysis board, puzzles, games against the computer, lessons and insights across
		your games. The <a href="/">home page</a> links to each one.
	</p>
	<h2>Where the parts come from</h2>
	<p>
		AirChess is built on open-source software and open data. The <a href="/credits">credits page</a>
		lists every part and its licence.
	</p>
	<h2>Source code</h2>
	<p>
		AirChess's own code is free software under the GNU General Public License, version 3 or later.
		You can read it, change it and share it under that licence. The
		<a href={SOURCE_URL} rel="noopener noreferrer">full source code is on GitHub</a>.
	</p>
</Prose>
