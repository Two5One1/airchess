<script lang="ts">
	import Prose from '#lib/layout/Prose.svelte';
</script>

<svelte:head>
	<title>Privacy · AirChess</title>
</svelte:head>

<Prose title="Privacy">
	<p>Last updated 27 November 2026, when game import arrived.</p>
	<p>
		AirChess has no accounts, no cookies, no adverts and no analytics or tracking scripts. Nobody at
		AirChess can see your games.
	</p>

	<h2>What is stored, and where</h2>
	<p>
		Your games, reviews, settings and scores are stored in your browser on this device, using its
		built-in storage (IndexedDB and local storage). They never leave your device unless you export a
		backup yourself. Clearing your browser's site data, or using <a href="/settings">Settings</a>
		to delete all data, removes them.
	</p>

	<h2>Hosting</h2>
	<p>
		Cloudflare hosts the files that make up AirChess. Like any web host, it receives the requests
		your browser makes to load the site, which include your IP address and browser details. AirChess
		does not add any logging or tracking of its own.
	</p>

	<h2>The chess engine</h2>
	<p>
		Stockfish runs inside your browser. Positions you analyse are not sent anywhere for analysis.
	</p>

	<h2>Puzzles</h2>
	<p>
		Puzzles are served by AirChess itself. Your puzzle rating and history are worked out and stored
		on this device; nothing about them is sent anywhere.
	</p>

	<h2>Importing games</h2>
	<p>
		When you type a username to find games or build an Insights report, your browser asks Chess.com
		or Lichess for that player's recent public games. Only the username you typed is sent. The
		games, the report and the engine's results are then saved on this device.
	</p>

	<h2>Lichess</h2>
	<p>
		When you open the Explorer tab on the analysis board, your browser sends the current position
		(as a FEN) to the Lichess opening explorer, which replies with the moves played from it. No
		other information goes with it.
	</p>
	<p>
		When a game is reviewed, the positions from its first moves are checked against the Lichess
		masters database in the same way, to find which moves are known opening theory.
	</p>
	<p>
		The Lichess players database needs you to connect a Lichess account. If you do, you sign in on
		lichess.org itself; AirChess never sees your Lichess password. Lichess gives your browser a
		token that proves who is asking and grants no other permissions. The token is stored only on
		this device and sent only to Lichess with explorer requests. You can disconnect at any time from
		the Explorer tab, which also asks Lichess to cancel the token.
	</p>

	<h2>Share links</h2>
	<p>
		A share link from the analysis board carries the game inside the link itself, after the # sign.
		That part of a link is never sent to any server, including AirChess's host.
	</p>
</Prose>
