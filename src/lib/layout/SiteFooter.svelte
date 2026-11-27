<script lang="ts">
	import { FOOTER_LINKS } from './nav';
</script>

<footer class="footer">
	<p class="line">AirChess is free, with no account. Your analysis stays on this device.</p>
	<nav aria-label="Site information">
		<ul>
			{#each FOOTER_LINKS as l (l.href)}
				<li><a href={l.href}>{l.label}</a></li>
			{/each}
		</ul>
	</nav>
</footer>

<style>
	.footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-5);
		max-width: 1200px;
		margin: var(--space-7) auto 0;
		padding: var(--space-5) var(--space-4) calc(var(--space-5) + env(safe-area-inset-bottom));
		color: var(--text);
		font-size: var(--text-sm);
	}

	.line {
		color: var(--text);
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		padding: 0 var(--space-2);
		color: var(--text);
		font-weight: 500;
	}
</style>
