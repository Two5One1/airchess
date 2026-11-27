<script lang="ts">
	/**
	 * Phase 0 logo concepts. None of these is used on the site until the owner picks one.
	 * concept 1: knight with a cloud mane. concept 2: knight's-move contrail. concept 3: wordmark with a sun or moon dot.
	 */
	let { concept, size = 56 }: { concept: 1 | 2 | 3; size?: number } = $props();

	const knight =
		'M15 35.5c0-5 2-8.1 5.2-10.5-2.6.4-5.2.9-7.2.2-2.4-.8-4-2.6-3.6-4.8.3-1.8 1.8-3.2 3.7-4.8 2.1-1.8 3.8-3.6 5.2-5.8l.3-3.4c1.6.6 2.9 1.6 3.7 2.9 5.5.5 10.3 4.5 11.2 10.7.8 5.6-.1 10.6-1.9 15.5z';
</script>

{#if concept === 1}
	<span class="lockup" style:--mark-size="{size}px">
		<svg width={size} height={size} viewBox="4 2 36 38" aria-hidden="true">
			<path d={knight} fill="var(--text)" />
			<g fill="var(--logo-cloud)" stroke="var(--text)" stroke-width="1.2">
				<circle cx="26.5" cy="12" r="4.2" />
				<circle cx="31" cy="16.5" r="4.4" />
				<circle cx="33" cy="22.5" r="4.2" />
				<circle cx="32.6" cy="28.6" r="3.8" />
			</g>
			<circle cx="16.4" cy="14.6" r="1.2" fill="var(--logo-cloud)" />
		</svg>
		<span class="word">AirChess</span>
	</span>
{:else if concept === 2}
	<span class="lockup" style:--mark-size="{size}px">
		<svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
			<defs>
				<linearGradient id="contrail" x1="0" y1="1" x2="1" y2="0">
					<stop offset="0" stop-color="var(--text)" stop-opacity="0.15" />
					<stop offset="0.75" stop-color="var(--text)" stop-opacity="1" />
				</linearGradient>
			</defs>
			<path
				d="M10 42V12h20"
				fill="none"
				stroke="url(#contrail)"
				stroke-width="5"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
			<circle cx="36.5" cy="12" r="5.5" fill="var(--accent)" />
		</svg>
		<span class="word">AirChess</span>
	</span>
{:else}
	<span class="lockup" style:--mark-size="{size}px">
		<span class="word big">A<span class="i">i<span class="dot"></span></span>rChess</span>
	</span>
{/if}

<style>
	.lockup {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		color: var(--text);
		--logo-cloud: #ffffff;
	}

	:global([data-theme='night']) .lockup {
		--logo-cloud: #c9d6ea;
	}

	.lockup svg {
		flex: none;
		width: var(--mark-size);
		height: var(--mark-size);
		max-width: none;
	}

	.word {
		font-size: 1.6rem;
		font-weight: 600;
		letter-spacing: -0.01em;
	}

	.word.big {
		font-size: 2.1rem;
	}

	.i {
		position: relative;
		display: inline-block;
	}

	/* Covers the i's own dot with the sun (Day) or a crescent moon (Night). */
	.dot {
		position: absolute;
		left: 50%;
		top: 0.08em;
		width: 0.34em;
		height: 0.34em;
		translate: -50% 0;
		border-radius: 50%;
		background: var(--accent);
		box-shadow: 0 0 0 0.045em var(--sky-top);
	}

	:global([data-theme='night']) .dot {
		background: var(--moon);
		mask: radial-gradient(circle at 72% 30%, transparent 0.13em, #000 0.135em);
		box-shadow: none;
	}
</style>
