/**
 * AirChess's only server code: the sync service at /api/sync. Every other request is a static
 * file, served by Cloudflare without running this Worker (see run_worker_first in wrangler.jsonc).
 *
 * The service stores records it cannot read. Each one arrives encrypted with a key that never
 * leaves the player's devices, under a record id that reveals nothing. A vault (one sync code's
 * data) is found by its id and opened with a token; only a SHA-256 hash of the token is stored.
 */
interface Env {
	ASSETS: Fetcher;
	DB: D1Database;
}

const VAULT_RE = /^[A-Za-z0-9_-]{22}$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
/** A push is at most this many characters of JSON. */
const MAX_PUSH = 1_500_000;
/** Each vault can hold this much. */
const VAULT_QUOTA = 50 * 1024 * 1024;
/** New vaults stop being created once all vaults together pass this, well under D1's 500 MB. */
const TOTAL_QUOTA = 400 * 1024 * 1024;
const PAGE_ROWS = 200;
const PAGE_BYTES = 600_000;

const HEADERS = {
	'content-type': 'application/json; charset=utf-8',
	'cache-control': 'no-store',
	'x-content-type-options': 'nosniff',
	'cross-origin-resource-policy': 'same-origin'
};

const reply = (body: unknown, status = 200) =>
	new Response(typeof body === 'string' ? body : JSON.stringify(body), {
		status,
		headers: HEADERS
	});

const fail = (status: number, error: string) => reply({ error }, status);

async function sha256(text: string): Promise<string> {
	const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function sameText(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

type Vault = { auth_hash: string; bytes: number };

async function handle(req: Request, url: URL, env: Env): Promise<Response> {
	const path = url.pathname;
	if (path !== '/api/sync/vault' && path !== '/api/sync/records') return fail(404, 'not-found');

	const vault = req.headers.get('x-vault') ?? '';
	const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
	if (!VAULT_RE.test(vault) || !TOKEN_RE.test(token)) return fail(400, 'bad-credentials');
	const authHash = await sha256(token);
	const row = await env.DB.prepare('SELECT auth_hash, bytes FROM vaults WHERE id = ?')
		.bind(vault)
		.first<Vault>();

	if (path === '/api/sync/vault' && req.method === 'POST') {
		if (row)
			return sameText(row.auth_hash, authHash) ? reply({ created: false }) : fail(409, 'taken');
		const total = await env.DB.prepare('SELECT COALESCE(SUM(bytes), 0) AS n FROM vaults').first<{
			n: number;
		}>();
		if ((total?.n ?? 0) > TOTAL_QUOTA) return fail(507, 'service-full');
		const now = Date.now();
		await env.DB.prepare(
			'INSERT INTO vaults (id, auth_hash, created_at, updated_at) VALUES (?, ?, ?, ?)'
		)
			.bind(vault, authHash, now, now)
			.run();
		return reply({ created: true }, 201);
	}

	if (!row) return fail(404, 'no-vault');
	if (!sameText(row.auth_hash, authHash)) return fail(401, 'wrong-token');

	if (path === '/api/sync/vault' && req.method === 'GET') return reply({ bytes: row.bytes });

	if (path === '/api/sync/vault' && req.method === 'DELETE') {
		await env.DB.batch([
			env.DB.prepare('DELETE FROM records WHERE vault = ?').bind(vault),
			env.DB.prepare('DELETE FROM vaults WHERE id = ?').bind(vault)
		]);
		return reply({ deleted: true });
	}

	if (path === '/api/sync/records' && req.method === 'GET') {
		const since = Math.max(0, Math.floor(Number(url.searchParams.get('since')) || 0));
		// First find how many records fit in one page, without reading their contents.
		const { results: sizes } = await env.DB.prepare(
			'SELECT seq, bytes FROM records WHERE vault = ? AND seq > ? ORDER BY seq LIMIT ?'
		)
			.bind(vault, since, PAGE_ROWS)
			.all<{ seq: number; bytes: number }>();
		if (!sizes.length) return reply({ records: [], next: since, more: false });
		let total = 0;
		let last = sizes[0].seq;
		for (const s of sizes) {
			if (total > 0 && total + s.bytes > PAGE_BYTES) break;
			total += s.bytes;
			last = s.seq;
		}
		const { results } = await env.DB.prepare(
			'SELECT rid, data, updated_at AS u, deleted AS d, seq FROM records WHERE vault = ? AND seq > ? AND seq <= ? ORDER BY seq'
		)
			.bind(vault, since, last)
			.all();
		const more = last !== sizes[sizes.length - 1].seq || sizes.length === PAGE_ROWS;
		return reply({ records: results, next: last, more });
	}

	if (path === '/api/sync/records' && req.method === 'POST') {
		const body = await req.text();
		if (body.length > MAX_PUSH) return fail(413, 'too-large');
		if (!body.startsWith('[')) return fail(400, 'bad-body');
		if (row.bytes + body.length > VAULT_QUOTA) return fail(507, 'vault-full');
		// The records go to SQLite as one JSON value, so this Worker never parses them.
		// Each accepted record takes the next change number; an older copy never replaces a newer one.
		await env.DB.batch([
			env.DB.prepare(
				`INSERT INTO records (vault, rid, data, updated_at, deleted, bytes, seq)
				SELECT ?1, j.value ->> '$.rid', j.value ->> '$.data',
					CAST(j.value ->> '$.u' AS INTEGER),
					CASE WHEN j.value ->> '$.d' THEN 1 ELSE 0 END,
					length(j.value ->> '$.data'),
					(SELECT seq FROM vaults WHERE id = ?1) + j.key + 1
				FROM json_each(?2) AS j
				WHERE typeof(j.value ->> '$.rid') = 'text' AND length(j.value ->> '$.rid') = 22
					AND typeof(j.value ->> '$.data') = 'text' AND length(j.value ->> '$.data') <= 1400000
					AND typeof(j.value ->> '$.u') = 'integer'
				ON CONFLICT (vault, rid) DO UPDATE SET
					data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted,
					bytes = excluded.bytes, seq = excluded.seq
				WHERE excluded.updated_at > records.updated_at`
			).bind(vault, body),
			env.DB.prepare(
				`UPDATE vaults SET seq = seq + json_array_length(?2), updated_at = ?3,
					bytes = (SELECT COALESCE(SUM(bytes), 0) FROM records WHERE vault = ?1)
				WHERE id = ?1`
			).bind(vault, body, Date.now())
		]);
		return reply({ ok: true });
	}

	return fail(405, 'method-not-allowed');
}

export default {
	async fetch(req, env): Promise<Response> {
		const url = new URL(req.url);
		if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
		try {
			return await handle(req, url, env);
		} catch (e) {
			const message = e instanceof Error ? e.message : String(e);
			if (/malformed JSON/i.test(message)) return fail(400, 'bad-body');
			console.error('sync error', message);
			return fail(500, 'server-error');
		}
	}
} satisfies ExportedHandler<Env>;
