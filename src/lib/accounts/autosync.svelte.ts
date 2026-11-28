import { db } from '#lib/db.js';
import { GameTree } from '#lib/chess/tree.js';
import { saveRemoteGames } from '#lib/games.js';
import { fetchChessComGames, fetchLichessGames, ImportError } from '#lib/import/remote.js';
import { prefs } from '#lib/prefs.svelte.js';
import { REVIEW_DEPTHS, runReview } from '#lib/review/runner.js';

/**
 * Linked accounts: the player's Chess.com and Lichess usernames. Each time AirChess opens it asks
 * both sites for games played since the last check and saves the new ones, then reviews the
 * newest few in the background while no page needs the engine.
 */
export type AccountSource = 'chesscom' | 'lichess';
export type LinkedAccounts = { chesscom?: string; lichess?: string; autoReview: boolean };

export const SOURCE_NAMES: Record<AccountSource, string> = {
	chesscom: 'Chess.com',
	lichess: 'Lichess'
};

/** Stored in the database, so it is part of backups and sync. */
const LINKED_KEY = 'accounts:linked';
/** Per device: when each account was last checked, and the games waiting for a review. */
const CHECKED_KEY = 'airchess:accounts-checked';
const QUEUE_KEY = 'airchess:review-queue';

const CHECK_EVERY_MS = 10 * 60_000;
const FETCH_COUNT = 30;
const AUTO_REVIEW_MAX = 5;
/** Pages that use the engine themselves. Background reviews pause while one is open. */
const ENGINE_PAGES = ['/analyse', '/play', '/review/', '/insights'];

type Checked = Partial<Record<AccountSource, { at: number; user: string }>>;

function readJson<T>(key: string, fallback: T): T {
	try {
		return (JSON.parse(localStorage.getItem(key) ?? 'null') as T) ?? fallback;
	} catch {
		return fallback;
	}
}

const readQueue = () => readJson<string[]>(QUEUE_KEY, []);
const writeQueue = (q: string[]) => localStorage.setItem(QUEUE_KEY, JSON.stringify(q));

export async function getLinked(): Promise<LinkedAccounts> {
	const v = (await db.kv.get(LINKED_KEY))?.value as Partial<LinkedAccounts> | undefined;
	return {
		chesscom: v?.chesscom || undefined,
		lichess: v?.lichess || undefined,
		autoReview: v?.autoReview ?? true
	};
}

class AutoSync {
	linked = $state<LinkedAccounts>({ autoReview: true });
	checking = $state(false);
	lastCheck = $state<{ at: number; added: number; errors: string[] } | null>(null);
	reviewing = $state<{ done: number; total: number } | null>(null);
	/** Goes up whenever games are added or a background review finishes, so lists can refresh. */
	changes = $state(0);
	/** Games waiting for a background review on this device. */
	queued = $state(0);

	#page = '/';
	#running = false;
	#abort: AbortController | null = null;

	get anyLinked() {
		return Boolean(this.linked.chesscom || this.linked.lichess);
	}

	async load() {
		this.linked = await getLinked();
		this.queued = readQueue().length;
	}

	async setLinked(next: LinkedAccounts) {
		this.linked = next;
		await db.kv.put({ key: LINKED_KEY, value: { ...next }, updatedAt: Date.now() });
	}

	/** Links one account, keeping the other as it was. */
	async link(source: AccountSource, username: string) {
		await this.load();
		await this.setLinked({ ...this.linked, [source]: username.trim() });
	}

	/** Fetches new games for every linked account that is due a check (or all of them if forced). */
	async check(force = false) {
		if (this.checking || typeof window === 'undefined') return;
		await this.load();
		const checked = readJson<Checked>(CHECKED_KEY, {});
		const due = (['chesscom', 'lichess'] as const).filter((s) => {
			const user = this.linked[s];
			if (!user) return false;
			const last = checked[s];
			return force || !last || last.user !== user || Date.now() - last.at > CHECK_EVERY_MS;
		});
		if (!due.length) {
			this.#pump();
			return;
		}

		this.checking = true;
		const added: string[] = [];
		const errors: string[] = [];
		for (const s of due) {
			const user = this.linked[s]!;
			try {
				const list =
					s === 'chesscom'
						? await fetchChessComGames(user, FETCH_COUNT)
						: await fetchLichessGames(user, FETCH_COUNT);
				added.push(...(await saveRemoteGames(list)));
				checked[s] = { at: Date.now(), user };
			} catch (e) {
				if (e instanceof ImportError && e.kind === 'no-games') {
					checked[s] = { at: Date.now(), user };
					continue;
				}
				errors.push(
					e instanceof ImportError ? e.message : `${SOURCE_NAMES[s]} could not be checked.`
				);
			}
		}
		localStorage.setItem(CHECKED_KEY, JSON.stringify(checked));
		this.lastCheck = { at: Date.now(), added: added.length, errors };
		this.checking = false;
		if (added.length) this.changes++;

		if (this.linked.autoReview && added.length) {
			const games = (await db.games.bulkGet(added)).filter((g) => g !== undefined);
			const newest = games
				.sort((a, b) => (b.playedAt ?? 0) - (a.playedAt ?? 0))
				.slice(0, AUTO_REVIEW_MAX)
				.map((g) => g.id);
			writeQueue([...new Set([...newest, ...readQueue()])]);
			this.queued = readQueue().length;
		}
		this.#pump();
	}

	/** Called on every navigation: pages that need the engine get it to themselves. */
	setPage(path: string) {
		this.#page = path;
		if (this.#paused()) this.#abort?.abort();
		else this.#pump();
	}

	resume() {
		if (this.#paused()) this.#abort?.abort();
		else this.#pump();
	}

	/**
	 * Reviews keep going in a background tab on a computer. Phones freeze hidden pages by
	 * themselves, and the review carries on from where it stopped when the page comes back.
	 */
	#paused() {
		return !this.linked.autoReview || ENGINE_PAGES.some((p) => this.#page.startsWith(p));
	}

	#depth() {
		// Phones review at the Quick depth to save battery; the review page can go deeper later.
		const phone = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
		return REVIEW_DEPTHS[phone ? 'quick' : prefs.reviewDepth];
	}

	async #pump() {
		if (this.#running || this.#paused() || !readQueue().length) return;
		this.#running = true;
		let done = 0;
		try {
			for (let queue = readQueue(); queue.length && !this.#paused(); queue = readQueue()) {
				const id = queue[0];
				const drop = () => {
					writeQueue(readQueue().filter((x) => x !== id));
					this.queued = readQueue().length;
				};
				const [game, review] = await Promise.all([db.games.get(id), db.reviews.get(id)]);
				if (!game || review?.complete) {
					drop();
					continue;
				}
				let tree: GameTree;
				try {
					tree = GameTree.fromPgn(game.pgn).tree;
				} catch {
					drop();
					continue;
				}
				this.reviewing = { done, total: done + queue.length };
				this.#abort = new AbortController();
				const result = await runReview(id, tree, this.#depth(), () => {}, this.#abort.signal);
				if (!result) break; // Paused: the review is saved and carries on later.
				drop();
				done++;
				this.changes++;
			}
		} catch {
			// The engine failed to start or stopped. The queue is kept for the next visit.
		} finally {
			this.#running = false;
			this.#abort = null;
			this.reviewing = null;
		}
	}
}

export const autosync = new AutoSync();
