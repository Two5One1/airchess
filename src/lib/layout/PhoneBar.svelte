<script lang="ts">
	import { page } from '$app/state';
	import NavIcon from './NavIcon.svelte';
	import { NAV, PHONE_BAR_MIN } from './nav';

	const MAIN = 4;
	const main = NAV.slice(0, MAIN);
	const extra = NAV.slice(MAIN);
	let moreOpen = $state(false);

	const isCurrent = (href: string) =>
		page.url.pathname === href || page.url.pathname.startsWith(href + '/');
</script>

{#if NAV.length >= PHONE_BAR_MIN}
	<nav class="bar" aria-label="Main">
		<ul>
			{#each main as item (item.href)}
				<li>
					<a href={item.href} aria-current={isCurrent(item.href) ? 'page' : undefined}>
						<NavIcon name={item.icon} />
						<span>{item.label}</span>
					</a>
				</li>
			{/each}
			{#if extra.length}
				<li>
					<button
						type="button"
						aria-expanded={moreOpen}
						aria-controls="phone-more"
						onclick={() => (moreOpen = !moreOpen)}
					>
						<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor">
							<circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle
								cx="19"
								cy="12"
								r="1.8"
							/>
						</svg>
						<span>More</span>
					</button>
				</li>
			{/if}
		</ul>
		{#if moreOpen}
			<ul class="more" id="phone-more">
				{#each extra as item (item.href)}
					<li>
						<a href={item.href} onclick={() => (moreOpen = false)}>
							<NavIcon name={item.icon} />
							{item.label}
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</nav>
	<div class="spacer" aria-hidden="true"></div>
{/if}

<style>
	.bar,
	.spacer {
		display: none;
	}

	@media (max-width: 860px) {
		.spacer {
			display: block;
			height: calc(var(--bottom-bar-h) + env(safe-area-inset-bottom));
		}

		.bar {
			display: block;
			position: fixed;
			left: 0;
			right: 0;
			bottom: 0;
			z-index: 10;
			padding-bottom: env(safe-area-inset-bottom);
			background: var(--surface-1);
			border-top: 1px solid var(--divider);
		}

		ul {
			display: grid;
			grid-auto-flow: column;
			grid-auto-columns: 1fr;
			margin: 0;
			padding: 0;
			list-style: none;
		}

		a,
		button {
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			gap: 2px;
			width: 100%;
			min-height: var(--bottom-bar-h);
			border: 0;
			background: none;
			color: var(--text-muted);
			font-size: var(--text-xs);
			font-weight: 500;
			text-decoration: none;
			cursor: pointer;
		}

		a[aria-current='page'] {
			color: var(--text);
			box-shadow: inset 0 3px 0 var(--action);
		}

		.more {
			position: absolute;
			right: var(--space-2);
			bottom: calc(100% + var(--space-2));
			grid-auto-flow: row;
			min-width: 200px;
			padding: var(--space-2);
			border-radius: var(--radius-panel);
			background: var(--surface-1);
			box-shadow: var(--shadow-float);
		}

		.more a {
			flex-direction: row;
			justify-content: flex-start;
			gap: var(--space-3);
			min-height: var(--tap);
			padding: 0 var(--space-3);
			font-size: var(--text-md);
			color: var(--text);
		}
	}
</style>
