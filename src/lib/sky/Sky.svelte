<script lang="ts">
	import { appearance } from '#lib/appearance.svelte.js';
	import { LAYERS, SHAPES, STRIP } from './clouds';
	import { seeded, sky } from './moments.svelte';

	const rand = seeded(20261127);
	const stars = Array.from({ length: 150 }, (_, i) => ({
		x: rand() * 1000,
		y: rand() * 560,
		r: 0.6 + rand() * 1.1,
		twinkle: i % 4 === 0,
		delay: (rand() * 6).toFixed(2),
		dur: (3.5 + rand() * 4).toFixed(2)
	}));

	const night = $derived(appearance.theme === 'night');
	const moment = $derived(sky.current);
</script>

<div
	class="sky"
	class:night
	class:clearing={moment?.name === 'clear' || moment?.name === 'part'}
	style:--alt={sky.altitude}
	aria-hidden="true"
>
	{#if night}
		<svg class="stars" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid slice">
			{#each stars as s, i (i)}
				<circle
					cx={s.x}
					cy={s.y}
					r={s.r}
					class:twinkle={s.twinkle}
					style:animation-delay="{s.delay}s"
					style:animation-duration="{s.dur}s"
				/>
			{/each}
		</svg>
		<div class="moon">
			<svg viewBox="0 0 100 100">
				<defs>
					<mask id="crescent">
						<rect width="100" height="100" fill="white" />
						<circle cx="66" cy="38" r="34" fill="black" />
					</mask>
					<radialGradient id="moon-halo">
						<stop offset="0.45" stop-color="var(--moon-halo)" />
						<stop offset="1" stop-color="transparent" />
					</radialGradient>
				</defs>
				<circle cx="50" cy="50" r="50" fill="url(#moon-halo)" />
				<circle cx="50" cy="50" r="22" fill="var(--moon)" mask="url(#crescent)" />
			</svg>
		</div>
	{:else}
		<div class="sun">
			<svg viewBox="0 0 100 100">
				<defs>
					<radialGradient id="sun-halo">
						<stop offset="0.3" stop-color="var(--sun-halo)" />
						<stop offset="1" stop-color="transparent" />
					</radialGradient>
				</defs>
				<circle cx="50" cy="50" r="50" fill="url(#sun-halo)" />
				<circle cx="50" cy="50" r="17" fill="var(--sun)" />
			</svg>
		</div>
	{/if}

	<div class="clouds">
		{#each LAYERS as layer (layer.name)}
			<div class="layer {layer.name}">
				<svg viewBox="0 0 {STRIP * 2} {layer.height}" preserveAspectRatio="xMinYMin meet">
					{#each [0, STRIP] as offset (offset)}
						{#each layer.clouds as c, i (i)}
							{@const shape = SHAPES[c.shape]}
							<g transform="translate({c.x + offset} {c.y}) scale({c.s})" fill="var(--cloud)">
								<ellipse
									cx={shape.base.cx}
									cy={shape.base.cy}
									rx={shape.base.rx}
									ry={shape.base.ry}
								/>
								{#each shape.puffs as p, j (j)}
									<circle cx={p.cx} cy={p.cy} r={p.r} />
								{/each}
							</g>
						{/each}
					{/each}
				</svg>
			</div>
		{/each}
	</div>

	{#if moment}
		{#key moment.id}
			<div class="moment {moment.name}" onanimationend={() => sky.done(moment.id)}>
				{#if moment.name === 'blunder'}
					{@const shape = SHAPES.tall}
					<svg viewBox="0 0 220 110">
						<g fill="var(--cloud-shadow)">
							<ellipse
								cx={shape.base.cx}
								cy={shape.base.cy}
								rx={shape.base.rx}
								ry={shape.base.ry}
							/>
							{#each shape.puffs as p, j (j)}
								<circle cx={p.cx} cy={p.cy} r={p.r} />
							{/each}
						</g>
					</svg>
				{/if}
			</div>
		{/key}
	{/if}
</div>

<style>
	.sky {
		position: fixed;
		inset: 0;
		z-index: -1;
		overflow: hidden;
		pointer-events: none;
		background: linear-gradient(to bottom, var(--sky-top) 0%, var(--sky-horizon) 85%);
	}

	.sun,
	.moon {
		position: absolute;
		top: clamp(-40px, 2vh, 30px);
		right: clamp(-40px, 6vw, 120px);
		width: clamp(160px, 22vw, 300px);
		aspect-ratio: 1;
	}

	/* On narrow screens the headline fills the width, so the sun and moon move into the
	   top corner behind the frosted header, where no text can sit on top of them. */
	@media (max-width: 700px) {
		.sun,
		.moon {
			top: -34px;
			right: -30px;
			width: 120px;
		}
	}

	.stars {
		position: absolute;
		inset: 0 0 25% 0;
		width: 100%;
		height: 75%;
	}

	.stars circle {
		fill: var(--star);
		opacity: 0.85;
	}

	.stars circle.twinkle {
		animation: twinkle ease-in-out infinite alternate;
	}

	@keyframes twinkle {
		from {
			opacity: 0.25;
		}
		to {
			opacity: 0.95;
		}
	}

	.clouds {
		position: absolute;
		inset: 0;
		/* Updraft: the clouds sink as the player climbs, up to a limit so the sky never empties. */
		transform: translateY(calc(min(var(--alt, 0), 24) * 14px));
		transition:
			transform 700ms var(--ease-out),
			opacity 600ms ease;
	}

	.layer {
		position: absolute;
		left: 0;
		width: max(200vw, 3200px);
	}

	.layer svg {
		width: 100%;
		height: auto;
	}

	.layer.far {
		top: 5vh;
		opacity: 0.55;
		animation: drift 420s linear infinite;
	}

	.layer.mid {
		top: 20vh;
		opacity: 0.75;
		animation: drift 260s linear infinite;
	}

	.layer.near {
		top: 56vh;
		opacity: 0.92;
		animation: drift 170s linear infinite;
	}

	.night .layer.far {
		opacity: 0.35;
	}

	.night .layer.mid {
		opacity: 0.45;
	}

	.night .layer.near {
		opacity: 0.55;
	}

	@keyframes drift {
		from {
			transform: translateX(0);
		}
		to {
			transform: translateX(-50%);
		}
	}

	:global([data-sky='off']) .layer,
	:global([data-sky='off']) .stars circle.twinkle {
		animation: none;
	}

	/* Moments */
	.clearing .clouds {
		animation: clear-out 1600ms var(--ease-out);
	}

	@keyframes clear-out {
		0%,
		100% {
			opacity: 1;
		}
		35%,
		60% {
			opacity: 0.15;
		}
	}

	.night.clearing .stars {
		animation: stars-bright 1600ms ease;
	}

	@keyframes stars-bright {
		0%,
		100% {
			filter: none;
		}
		40% {
			filter: brightness(1.6) drop-shadow(0 0 2px var(--star));
		}
	}

	.moment {
		position: absolute;
		inset: 0;
	}

	.moment.part,
	.moment.clear {
		animation: hold 1600ms linear;
	}

	@keyframes hold {
		to {
			opacity: 1;
		}
	}

	/* Brilliant, Day: sun rays break through behind the clouds. */
	.sky:not(.night) .moment.brilliant {
		background: repeating-conic-gradient(
			from 0deg at calc(100% - clamp(40px, 17vw, 270px)) clamp(40px, 12vh, 180px),
			rgb(255 226 150 / 0.42) 0deg 5deg,
			transparent 5deg 16deg
		);
		mask-image: radial-gradient(
			circle at calc(100% - clamp(40px, 17vw, 270px)) clamp(40px, 12vh, 180px),
			black 0%,
			transparent 60%
		);
		animation: rays 1300ms var(--ease-out) forwards;
	}

	@keyframes rays {
		0% {
			opacity: 0;
		}
		30% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}

	/* Brilliant, Night: a shooting star. */
	.night .moment.brilliant::before {
		content: '';
		position: absolute;
		top: 12vh;
		left: 18vw;
		width: 160px;
		height: 2px;
		border-radius: 2px;
		background: linear-gradient(to left, var(--star), transparent);
		transform: rotate(-18deg);
		animation: shoot 900ms ease-out forwards;
	}

	@keyframes shoot {
		0% {
			opacity: 0;
			translate: 0 0;
		}
		20% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			translate: 42vw 13vw;
		}
	}

	/* Great, Day: one soft sunbeam. */
	.sky:not(.night) .moment.great {
		background: linear-gradient(
			200deg,
			transparent 30%,
			rgb(255 230 160 / 0.4) 42%,
			transparent 54%
		);
		animation: rays 1000ms ease forwards;
	}

	/* Great, Night: a single star brightens. */
	.night .moment.great::before {
		content: '';
		position: absolute;
		top: 16vh;
		left: 34vw;
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--star);
		box-shadow: 0 0 12px 4px rgb(244 241 230 / 0.6);
		animation: star-pop 1000ms ease forwards;
	}

	@keyframes star-pop {
		0%,
		100% {
			opacity: 0;
			scale: 0.4;
		}
		40% {
			opacity: 1;
			scale: 1.4;
		}
	}

	/* Blunder: a cloud shadow slides across (Day), a cloud passes the moon (Night). */
	.moment.blunder svg {
		position: absolute;
		top: 2vh;
		left: 0;
		width: clamp(260px, 40vw, 560px);
		animation: pass 1400ms ease-in-out forwards;
	}

	.night .moment.blunder svg {
		top: clamp(-30px, 1vh, 20px);
	}

	@keyframes pass {
		0% {
			opacity: 0;
			translate: -40vw 0;
		}
		25%,
		75% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			translate: 105vw 0;
		}
	}
</style>
