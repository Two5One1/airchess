<script lang="ts">
	import { page } from '$app/state';
	import NavIcon from './NavIcon.svelte';
	import ThemeSwitch from './ThemeSwitch.svelte';
	import { NAV, PHONE_BAR_MIN } from './nav';

	// While there are too few pages for the phone bar, phones keep the links in the header.
	const phoneBar = NAV.length >= PHONE_BAR_MIN;

	const isCurrent = (href: string) =>
		page.url.pathname === href || page.url.pathname.startsWith(href + '/');
</script>

<header class="header">
	<a class="skip" href="#main">Skip to content</a>
	<!-- Logo placeholder: the plain wordmark until a logo concept is approved. -->
	<a class="brand" href="/" aria-label="AirChess home">AirChess</a>

	{#if NAV.length}
		<nav aria-label="Main" class:phone-bar={phoneBar}>
			<ul>
				{#each NAV as item (item.href)}
					<li>
						<a href={item.href} aria-current={isCurrent(item.href) ? 'page' : undefined}>
							<NavIcon name={item.icon} size={20} />
							{item.label}
						</a>
					</li>
				{/each}
			</ul>
		</nav>
	{/if}

	<div class="tools">
		<ThemeSwitch />
		<a
			class="settings"
			href="/settings"
			aria-label="Settings"
			aria-current={isCurrent('/settings') ? 'page' : undefined}
		>
			<NavIcon name="settings" size={20} />
			<span class="settings-text">Settings</span>
		</a>
	</div>
</header>

<style>
	.header {
		position: sticky;
		top: 0;
		z-index: 10;
		display: flex;
		align-items: center;
		gap: var(--space-4);
		min-height: var(--header-h);
		padding: var(--space-2) max(var(--space-4), env(safe-area-inset-left));
		/* The only frosted surface on the site: the sky shows through as you scroll. */
		background: color-mix(in srgb, var(--surface-1) 80%, transparent);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		border-bottom: 1px solid var(--divider);
	}

	.skip {
		position: absolute;
		left: var(--space-2);
		top: -100px;
		padding: var(--space-2) var(--space-3);
		background: var(--surface-1);
		border-radius: var(--radius-control);
	}

	.skip:focus {
		top: var(--space-2);
	}

	.brand {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		font-size: 1.35rem;
		font-weight: 600;
		letter-spacing: -0.01em;
		color: var(--text);
		text-decoration: none;
	}

	nav ul {
		display: flex;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	nav a,
	.settings {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border-radius: var(--radius-control);
		color: var(--text);
		text-decoration: none;
		font-weight: 500;
	}

	nav a:hover,
	.settings:hover {
		background: var(--surface-hover);
	}

	nav a[aria-current='page'],
	.settings[aria-current='page'] {
		background: var(--surface-2);
		box-shadow: inset 0 -2px 0 var(--action);
	}

	.tools {
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}

	@media (max-width: 860px) {
		nav.phone-bar {
			display: none;
		}

		nav a {
			padding: 0 var(--space-2);
		}
	}

	@media (max-width: 520px) {
		.settings-text {
			display: none;
		}

		.settings {
			padding: 0 var(--space-2);
			min-width: var(--tap);
			justify-content: center;
		}
	}
</style>
