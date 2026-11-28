import { db } from '#lib/db.js';
import {
	deriveKeys,
	hashText,
	newCode,
	normaliseCode,
	recordId,
	seal,
	unseal,
	type SyncKeys
} from './crypto.js';
import { decide, syncsKey } from './merge.js';

/**
 * Sync between devices with a sync code. Every record is encrypted on this device before it is
 * sent, so the server stores data it cannot read. Each sync first fetches what changed elsewhere
 * since the last one, merges it (the newer edit wins), then sends what changed here.
 */
export const CODE_KEY = 'airchess:sync';
export const STATE_KEY = 'airchess:sync-state';

const TABLES = ['games', 'reviews', 'puzzles', 'kv'] as const;
type TableName = (typeof TABLES)[number];

const BATCH_BYTES = 1_200_000;
const MAX_RECORD = 1_400_000;
const EVERY_MS = 3 * 60_000;
const AFTER_CHANGE_MS = 6_000;
/** Syncs started by changes here are at least this far apart. */
const MIN_GAP_MS = 30_000;
const IN_PROGRESS_MS = 60_000;

/** For every record known to be in step with the server: its hash, table and key. */
type Synced = Record<string, [hash: string, table: string, key: string]>;
type State = { cursor: number; scannedAt: number; lastSync: number | null; synced: Synced };
type Wire = { rid: string; data: string; u: number; d?: number };
type Plain = { t: string; k: string; v: Record<string, unknown> | null };
type Outgoing = {
	rid: string;
	t: string;
	k: string;
	v: Record<string, unknown> | null;
	hash?: string;
	u: number;
};

export class SyncError extends Error {
	constructor(
		message: string,
		readonly kind: 'offline' | 'auth' | 'gone' | 'quota' | 'server' | 'code'
	) {
		super(message);
	}
}

const emptyState = (): State => ({ cursor: 0, scannedAt: 0, lastSync: null, synced: {} });

function readState(): State {
	try {
		return { ...emptyState(), ...JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}') };
	} catch {
		return emptyState();
	}
}

const writeState = (s: State) => localStorage.setItem(STATE_KEY, JSON.stringify(s));
const keyOf = (t: string, row: Record<string, unknown>) => String(t === 'kv' ? row.key : row.id);

class Sync {
	code = $state<string | null>(null);
	busy = $state(false);
	lastSync = $state<number | null>(null);
	error = $state<string | null>(null);
	/** Goes up whenever a sync wrote records here, so pages can reload what they show. */
	changes = $state(0);

	#keys: { code: string; keys: SyncKeys } | null = null;
	#rids = new Map<string, string>();
	#applying = false;
	#again = false;
	#soonTimer: ReturnType<typeof setTimeout> | undefined;
	#started = false;

	get enabled() {
		return this.code !== null;
	}

	/** Reads the saved code, hooks into the database and runs a first sync. */
	start(): Promise<void> {
		if (this.#started || typeof window === 'undefined') return Promise.resolve();
		this.#started = true;
		this.code = localStorage.getItem(CODE_KEY);
		this.lastSync = readState().lastSync;
		for (const table of [db.games, db.reviews, db.puzzles, db.kv]) {
			table.hook('creating', () => this.#soon());
			table.hook('updating', () => this.#soon());
			table.hook('deleting', () => this.#soon());
		}
		setInterval(() => {
			if (document.visibilityState === 'visible') this.syncNow();
		}, EVERY_MS);
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState === 'visible' && Date.now() - (this.lastSync ?? 0) > 60_000)
				this.syncNow();
		});
		window.addEventListener('online', () => this.syncNow());
		return this.syncNow();
	}

	/** Makes a new sync code for this device and uploads everything. */
	async turnOn() {
		const code = newCode();
		const keys = await deriveKeys(code);
		await this.#api(keys, 'POST', '/vault');
		this.#use(code);
		await this.syncNow();
	}

	/** Connects this device to an existing code, merging what is here with what is synced. */
	async join(input: string) {
		const code = normaliseCode(input);
		if (!code)
			throw new SyncError(
				'That is not a sync code. A sync code has 25 letters and numbers.',
				'code'
			);
		const keys = await deriveKeys(code);
		await this.#api(keys, 'GET', '/vault');
		this.#use(code);
		await this.syncNow();
	}

	/** Stops syncing on this device. Data here and the synced copy are both kept. */
	turnOff() {
		localStorage.removeItem(CODE_KEY);
		localStorage.removeItem(STATE_KEY);
		this.code = null;
		this.lastSync = null;
		this.#keys = null;
		this.#rids.clear();
		clearTimeout(this.#soonTimer);
		this.#soonTimer = undefined;
	}

	/** Deletes the synced copy from the server, then turns sync off here. */
	async deleteSynced() {
		if (!this.code) return;
		await this.#api(await this.#getKeys(), 'DELETE', '/vault');
		this.turnOff();
	}

	async syncNow(): Promise<void> {
		if (!this.code) return;
		if (this.busy) {
			this.#again = true;
			return;
		}
		this.busy = true;
		try {
			const keys = await this.#getKeys();
			const state = readState();
			const wrote = await this.#pull(keys, state);
			await this.#push(keys, state);
			state.lastSync = Date.now();
			writeState(state);
			this.lastSync = state.lastSync;
			this.error = null;
			if (wrote) this.changes++;
		} catch (e) {
			if (e instanceof SyncError && (e.kind === 'gone' || e.kind === 'auth')) {
				this.turnOff();
				this.error =
					'The synced copy for this code no longer exists, so sync was turned off on this device. Everything on this device is still here.';
			} else {
				this.error =
					e instanceof SyncError
						? e.message
						: 'Sync stopped because of an error. It will try again shortly.';
			}
		} finally {
			this.busy = false;
			if (this.#again) {
				this.#again = false;
				this.#soon();
			}
		}
	}

	#use(code: string) {
		localStorage.setItem(CODE_KEY, code);
		writeState(emptyState());
		this.#rids.clear();
		this.code = code;
		this.error = null;
	}

	/**
	 * Syncs a few seconds after the first change. Later changes in that window ride along, so a
	 * review that saves its progress every few seconds still gets synced while it runs.
	 */
	#soon() {
		if (!this.code || this.#applying || this.#soonTimer) return;
		const wait = Math.max(AFTER_CHANGE_MS, (this.lastSync ?? 0) + MIN_GAP_MS - Date.now());
		this.#soonTimer = setTimeout(() => {
			this.#soonTimer = undefined;
			this.syncNow();
		}, wait);
	}

	async #getKeys(): Promise<SyncKeys> {
		if (!this.code) throw new SyncError('Sync is off.', 'code');
		if (this.#keys?.code !== this.code) {
			this.#keys = { code: this.code, keys: await deriveKeys(this.code) };
			this.#rids.clear();
		}
		return this.#keys.keys;
	}

	async #rid(keys: SyncKeys, t: string, k: string): Promise<string> {
		const id = `${t}\u0000${k}`;
		let rid = this.#rids.get(id);
		if (!rid) {
			rid = await recordId(keys.mac, t, k);
			this.#rids.set(id, rid);
		}
		return rid;
	}

	async #pull(keys: SyncKeys, state: State): Promise<boolean> {
		let wrote = false;
		for (;;) {
			const page = await this.#api<{ records: Wire[]; next: number; more: boolean }>(
				keys,
				'GET',
				`/records?since=${state.cursor}`
			);
			const items: { w: Wire; p: Plain }[] = [];
			for (const w of page.records) {
				try {
					const p = JSON.parse(await unseal(keys.aes, w.data)) as Plain;
					if (!TABLES.includes(p.t as TableName) || (p.t === 'kv' && !syncsKey(p.k))) continue;
					items.push({ w, p });
				} catch {
					// Unreadable (from a newer version of AirChess, or damaged): leave it on the server.
				}
			}
			if (items.length && (await this.#apply(items, state))) wrote = true;
			state.cursor = page.next;
			writeState(state);
			if (!page.more) break;
		}
		return wrote;
	}

	async #apply(items: { w: Wire; p: Plain }[], state: State): Promise<boolean> {
		let wrote = false;
		this.#applying = true;
		try {
			await db.transaction('rw', db.games, db.reviews, db.puzzles, db.kv, async () => {
				for (const { w, p } of items) {
					const table = db.table(p.t);
					const local = (await table.get(p.k)) as { updatedAt?: number } | undefined;
					const localHash = local ? hashText(JSON.stringify(local)) : undefined;
					const deleted = Boolean(w.d) || p.v === null;
					const d = decide(local, localHash, state.synced[w.rid]?.[0], w.u, deleted);
					if (d === 'apply' && p.v) {
						await table.put(p.v);
						state.synced[w.rid] = [hashText(JSON.stringify(p.v)), p.t, p.k];
						wrote = true;
					} else if (d === 'delete') {
						await table.delete(p.k);
						delete state.synced[w.rid];
						wrote = true;
					} else if (deleted && !local) {
						delete state.synced[w.rid];
					}
				}
			});
		} finally {
			this.#applying = false;
		}
		return wrote;
	}

	async #push(keys: SyncKeys, state: State) {
		const scanStart = Date.now();
		// A little overlap, so a write that landed during the last scan is not missed.
		const since = state.scannedAt - 10_000;
		const outgoing: Outgoing[] = [];
		const present = new Set<string>();

		for (const t of TABLES) {
			const table = db.table(t);
			const all = ((await table.toCollection().primaryKeys()) as string[]).filter(
				(k) => t !== 'kv' || syncsKey(k)
			);
			const ridOf = new Map<string, string>();
			for (const k of all) {
				const rid = await this.#rid(keys, t, k);
				ridOf.set(k, rid);
				present.add(rid);
			}
			let rows: Record<string, unknown>[];
			if (t === 'kv') {
				rows = (await table.toArray()).filter((r) => syncsKey(String(r.key)));
			} else {
				// Only records changed since the last scan, plus any never synced (an undone delete).
				const recent = (await table.where('updatedAt').above(since).toArray()) as Record<
					string,
					unknown
				>[];
				const seen = new Set(recent.map((r) => keyOf(t, r)));
				const missing = all.filter((k) => !seen.has(k) && !state.synced[ridOf.get(k)!]);
				const extra = (await table.bulkGet(missing)).filter(Boolean) as Record<string, unknown>[];
				rows = [...recent, ...extra];
			}
			for (const row of rows) {
				const k = keyOf(t, row);
				const rid = ridOf.get(k);
				if (!rid) continue;
				// A review still running saves every few seconds. It is sent once it finishes,
				// or once it has sat unfinished for a minute.
				if (
					t === 'reviews' &&
					row.complete === false &&
					Date.now() - Number(row.updatedAt) < IN_PROGRESS_MS
				)
					continue;
				const hash = hashText(JSON.stringify(row));
				if (state.synced[rid]?.[0] === hash) continue;
				const u = typeof row.updatedAt === 'number' ? row.updatedAt : Date.now();
				outgoing.push({ rid, t, k, v: row, hash, u });
			}
		}
		for (const [rid, [, t, k]] of Object.entries(state.synced)) {
			if (!present.has(rid)) outgoing.push({ rid, t, k, v: null, u: Date.now() });
		}

		let batch: Wire[] = [];
		let sent: Outgoing[] = [];
		let size = 2;
		const flush = async () => {
			if (!batch.length) return;
			await this.#api(keys, 'POST', '/records', JSON.stringify(batch));
			for (const o of sent) {
				if (o.v === null) delete state.synced[o.rid];
				else state.synced[o.rid] = [o.hash!, o.t, o.k];
			}
			writeState(state);
			batch = [];
			sent = [];
			size = 2;
		};
		for (const o of outgoing) {
			const data = await seal(keys.aes, JSON.stringify({ t: o.t, k: o.k, v: o.v }));
			if (data.length > MAX_RECORD) continue;
			const len = data.length + 64;
			if (batch.length && (size + len > BATCH_BYTES || batch.length >= 200)) await flush();
			batch.push(o.v === null ? { rid: o.rid, data, u: o.u, d: 1 } : { rid: o.rid, data, u: o.u });
			sent.push(o);
			size += len;
		}
		await flush();
		state.scannedAt = scanStart;
		writeState(state);
	}

	async #api<T = unknown>(keys: SyncKeys, method: string, path: string, body?: string): Promise<T> {
		let res: Response;
		try {
			res = await fetch(`/api/sync${path}`, {
				method,
				headers: {
					authorization: `Bearer ${keys.token}`,
					'x-vault': keys.vault,
					...(body ? { 'content-type': 'application/json' } : {})
				},
				body,
				cache: 'no-store'
			});
		} catch {
			throw new SyncError(
				'Could not reach the sync service. AirChess will try again when you are back online.',
				'offline'
			);
		}
		if (res.status === 404)
			throw new SyncError(
				'No synced data was found for that code. Check the code and try again.',
				'gone'
			);
		if (res.status === 401 || res.status === 409)
			throw new SyncError('That sync code was not accepted.', 'auth');
		if (res.status === 413 || res.status === 507)
			throw new SyncError(
				'Your synced copy is full (the limit is 50 MB). Delete some old games to keep syncing.',
				'quota'
			);
		if (!res.ok)
			throw new SyncError(
				'The sync service had a problem. AirChess will try again shortly.',
				'server'
			);
		return (await res.json()) as T;
	}
}

export const sync = new Sync();
