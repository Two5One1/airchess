import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Single-page app: Cloudflare serves index.html for any address that is not a file.
			adapter: adapter({ fallback: 'index.html' }),
			// Content Security Policy for scripts and connections. SvelteKit adds hashes for its own
			// start-up script. Header-only rules (frame-ancestors) live in static/_headers.
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['self'],
					'script-src': ['self', 'wasm-unsafe-eval'],
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:', 'blob:'],
					'font-src': ['self'],
					// Lichess: sign-in, game import and the opening explorer. Chess.com: game import.
					'connect-src': [
						'self',
						'https://lichess.org',
						'https://explorer.lichess.ovh',
						'https://api.chess.com'
					],
					'worker-src': ['self', 'blob:']
				}
			}
		})
	],
	// In development the sync service runs in Wrangler (npm run preview:cf, port 8787).
	server: {
		proxy: { '/api': 'http://127.0.0.1:8787' }
	},
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
