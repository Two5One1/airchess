import { parseInfo, toWhite, type InfoLine, type Score } from './uci';

/**
 * One shared Stockfish for the whole site (plan section 7.1). The analysis board, the review queue
 * and the bots all go through this manager, so two features never fight over the engine.
 * A new search always stops the previous one first, as UCI requires.
 */

export type EngineLine = {
	multipv: number;
	depth: number;
	/** From White's point of view. */
	score: Score;
	pv: string[];
};

export type SearchUpdate = {
	fen: string;
	depth: number;
	lines: EngineLine[];
	done: boolean;
	bestmove?: string;
	nps?: number;
};

export type SearchOptions = {
	multipv?: number;
	depth?: number;
	movetime?: number;
	/** Search until stop() is called. */
	infinite?: boolean;
	/** UCI options to set for this search only (for example a bot's strength). */
	options?: Record<string, string | number | boolean>;
};

export type EngineStatus = 'off' | 'loading' | 'ready' | 'error';

type Job = {
	fen: string;
	opts: SearchOptions;
	onUpdate: (u: SearchUpdate) => void;
	resolve: (u: SearchUpdate) => void;
	lines: Map<number, EngineLine>;
	depth: number;
	nps?: number;
	stopped: boolean;
};

const ENGINE_NAME = 'Stockfish 19 (lite)';

class EngineManager {
	status = $state<EngineStatus>('off');
	error = $state<string | null>(null);
	threads = $state(1);
	readonly name = ENGINE_NAME;

	#worker: Worker | null = null;
	#ready: Promise<void> | null = null;
	#waiters: { match: (l: string) => boolean; resolve: () => void }[] = [];
	#current: Job | null = null;
	#pending: Job | null = null;
	#appliedOptions = new Map<string, string>();
	#lastEmit = 0;

	/** Loads Stockfish on first use. Safe to call many times. */
	start(): Promise<void> {
		if (this.#ready) return this.#ready;
		this.status = 'loading';
		this.error = null;
		this.#ready = this.#boot().then(
			() => {
				this.status = 'ready';
			},
			(err) => {
				this.status = 'error';
				this.error = err instanceof Error ? err.message : String(err);
				this.#worker?.terminate();
				this.#worker = null;
				this.#ready = null;
				throw err;
			}
		);
		return this.#ready;
	}

	async #boot() {
		const cores = navigator.hardwareConcurrency || 2;
		// The multi-threaded build needs a cross-origin isolated page (set in static/_headers).
		const multi = typeof SharedArrayBuffer !== 'undefined' && self.crossOriginIsolated && cores > 2;
		const flavour = multi ? 'lite' : 'lite-single';
		const worker = new Worker(`/engine/stockfish-${flavour}.js`);
		this.#worker = worker;
		worker.onmessage = (e) => this.#onLine(String(e.data));
		worker.onerror = () => {
			this.status = 'error';
			this.error = 'The engine stopped unexpectedly.';
		};
		this.#send('uci');
		await this.#waitFor((l) => l === 'uciok', 20000, 'The engine did not start in time.');
		this.threads = multi ? Math.min(cores - 1, 4) : 1;
		if (multi) this.#send(`setoption name Threads value ${this.threads}`);
		this.#send('setoption name Hash value 32');
		this.#send('setoption name UCI_ShowWDL value false');
		this.#send('isready');
		await this.#waitFor((l) => l === 'readyok', 20000, 'The engine did not get ready in time.');
	}

	/**
	 * Starts a search. Any search already running is stopped first. The returned promise
	 * resolves with the final update when the engine reports its best move.
	 */
	async search(
		fen: string,
		opts: SearchOptions,
		onUpdate: (u: SearchUpdate) => void = () => {}
	): Promise<SearchUpdate> {
		await this.start();
		return new Promise((resolve) => {
			const job: Job = { fen, opts, onUpdate, resolve, lines: new Map(), depth: 0, stopped: false };
			if (this.#current) {
				// Replace anything waiting, then stop the running search; the new job starts on its bestmove.
				if (this.#pending) this.#finish(this.#pending, undefined);
				this.#pending = job;
				if (!this.#current.stopped) {
					this.#current.stopped = true;
					this.#send('stop');
				}
			} else {
				this.#run(job);
			}
		});
	}

	/** Stops the running search, if any. Its promise still resolves with what was found. */
	stop() {
		if (this.#pending) {
			this.#finish(this.#pending, undefined);
			this.#pending = null;
		}
		if (this.#current && !this.#current.stopped) {
			this.#current.stopped = true;
			this.#send('stop');
		}
	}

	/** Clears the engine's memory between unrelated games. */
	newGame() {
		if (this.#worker && !this.#current) this.#send('ucinewgame');
	}

	#run(job: Job) {
		this.#current = job;
		// Full strength unless a search asks otherwise, so a bot game never weakens later analysis.
		const wanted = {
			MultiPV: job.opts.multipv ?? 1,
			UCI_LimitStrength: false,
			'Skill Level': 20,
			...job.opts.options
		};
		for (const [name, value] of Object.entries(wanted)) {
			const v = String(value);
			if (this.#appliedOptions.get(name) !== v) {
				this.#send(`setoption name ${name} value ${v}`);
				this.#appliedOptions.set(name, v);
			}
		}
		this.#send(`position fen ${job.fen}`);
		const go = job.opts.infinite
			? 'go infinite'
			: job.opts.movetime
				? `go movetime ${job.opts.movetime}`
				: `go depth ${job.opts.depth ?? 18}`;
		this.#send(go);
	}

	#onLine(line: string) {
		for (const w of [...this.#waiters]) {
			if (w.match(line)) {
				this.#waiters.splice(this.#waiters.indexOf(w), 1);
				w.resolve();
			}
		}
		const job = this.#current;
		if (!job) return;

		if (line.startsWith('bestmove')) {
			const best = line.split(' ')[1];
			this.#current = null;
			this.#finish(job, best && best !== '(none)' ? best : undefined);
			const next = this.#pending;
			this.#pending = null;
			if (next) this.#run(next);
			return;
		}

		const info: InfoLine | null = parseInfo(line);
		if (!info || info.bound || job.stopped) return;
		const whiteToMove = job.fen.split(' ')[1] === 'w';
		job.lines.set(info.multipv, {
			multipv: info.multipv,
			depth: info.depth,
			score: toWhite(info.score, whiteToMove),
			pv: info.pv
		});
		job.depth = Math.max(job.depth, info.depth);
		job.nps = info.nps ?? job.nps;
		// Throttle updates so the page redraws a few times a second, not hundreds.
		const now = performance.now();
		if (now - this.#lastEmit > 120) {
			this.#lastEmit = now;
			job.onUpdate(this.#snapshot(job, false));
		}
	}

	#snapshot(job: Job, done: boolean, bestmove?: string): SearchUpdate {
		const lines = [...job.lines.values()]
			.filter((l) => l.multipv <= (job.opts.multipv ?? 1))
			.sort((a, b) => a.multipv - b.multipv);
		return { fen: job.fen, depth: job.depth, lines, done, bestmove, nps: job.nps };
	}

	#finish(job: Job, bestmove: string | undefined) {
		const u = this.#snapshot(job, true, bestmove);
		job.onUpdate(u);
		job.resolve(u);
	}

	#send(cmd: string) {
		this.#worker?.postMessage(cmd);
	}

	#waitFor(match: (l: string) => boolean, ms: number, message: string) {
		return new Promise<void>((resolve, reject) => {
			const t = setTimeout(() => reject(new Error(message)), ms);
			this.#waiters.push({
				match,
				resolve: () => {
					clearTimeout(t);
					resolve();
				}
			});
		});
	}
}

export const engine = new EngineManager();
