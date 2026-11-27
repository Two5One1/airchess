import { db } from '#lib/db.js';

/**
 * Sign in with Lichess (OAuth with PKCE), used only for the Lichess-players opening explorer.
 * No AirChess server is involved: the browser talks to Lichess directly, and the token is kept
 * on this device. The token asks for no permissions beyond proving who is asking.
 */
const LICHESS = 'https://lichess.org';
const CLIENT_ID = 'airchess';
const TOKEN_KEY = 'lichess:token';
const PENDING_KEY = 'airchess:lichess-oauth';

export type LichessToken = { token: string; expiresAt: number };

function redirectUri() {
	return `${location.origin}/auth/lichess`;
}

function base64url(bytes: ArrayBuffer | Uint8Array): string {
	const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
	let s = '';
	for (const x of b) s += String.fromCharCode(x);
	return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomString(n = 32) {
	return base64url(crypto.getRandomValues(new Uint8Array(n)));
}

/** Leaves AirChess for the Lichess sign-in page. Lichess sends the browser back to /auth/lichess. */
export async function startLichessSignIn(returnTo: string) {
	const verifier = randomString(48);
	const state = randomString(16);
	const challenge = base64url(
		await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
	);
	sessionStorage.setItem(PENDING_KEY, JSON.stringify({ verifier, state, returnTo }));
	const url = new URL(`${LICHESS}/oauth`);
	url.search = new URLSearchParams({
		response_type: 'code',
		client_id: CLIENT_ID,
		redirect_uri: redirectUri(),
		code_challenge_method: 'S256',
		code_challenge: challenge,
		scope: '',
		state
	}).toString();
	location.assign(url.toString());
}

export class LichessAuthError extends Error {}

/** Finishes sign-in on the callback page. Returns where to send the player next. */
export async function finishLichessSignIn(params: URLSearchParams): Promise<string> {
	const raw = sessionStorage.getItem(PENDING_KEY);
	sessionStorage.removeItem(PENDING_KEY);
	if (params.get('error')) {
		throw new LichessAuthError(
			params.get('error') === 'access_denied'
				? 'You chose not to connect Lichess. Nothing was changed.'
				: 'Lichess did not complete the sign-in.'
		);
	}
	if (!raw)
		throw new LichessAuthError('This sign-in link has expired. Start again from the explorer.');
	const pending = JSON.parse(raw) as { verifier: string; state: string; returnTo: string };
	const code = params.get('code');
	if (!code || params.get('state') !== pending.state) {
		throw new LichessAuthError(
			'The sign-in reply from Lichess did not match. Start again from the explorer.'
		);
	}
	const res = await fetch(`${LICHESS}/api/token`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			grant_type: 'authorization_code',
			code,
			code_verifier: pending.verifier,
			redirect_uri: redirectUri(),
			client_id: CLIENT_ID
		})
	});
	if (!res.ok) throw new LichessAuthError('Lichess did not accept the sign-in. Try again.');
	const body = (await res.json()) as { access_token: string; expires_in?: number };
	const token: LichessToken = {
		token: body.access_token,
		expiresAt: Date.now() + (body.expires_in ?? 60 * 60 * 24 * 365) * 1000
	};
	await db.kv.put({ key: TOKEN_KEY, value: token, updatedAt: Date.now() });
	return pending.returnTo.startsWith('/') ? pending.returnTo : '/analyse';
}

export async function getLichessToken(): Promise<string | null> {
	const row = await db.kv.get(TOKEN_KEY);
	const t = row?.value as LichessToken | undefined;
	if (!t || t.expiresAt < Date.now()) return null;
	return t.token;
}

/** Disconnects: asks Lichess to revoke the token, then forgets it either way. */
export async function disconnectLichess() {
	const token = await getLichessToken();
	if (token) {
		await fetch(`${LICHESS}/api/token`, {
			method: 'DELETE',
			headers: { Authorization: `Bearer ${token}` }
		}).catch(() => undefined);
	}
	await db.kv.delete(TOKEN_KEY);
}

export async function forgetLichessToken() {
	await db.kv.delete(TOKEN_KEY);
}
