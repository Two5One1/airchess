import { db } from './db';

/**
 * One-file backup of everything AirChess keeps on this device (plan section 8).
 * The format number goes up whenever the shape changes, so newer versions can still read old backups.
 */
export const BACKUP_FORMAT = 1;
const LOCAL_PREFIX = 'airchess:';
/**
 * Settings that belong to this device only. The sync code above all: a backup file shared
 * with someone must not let them read the synced copy.
 */
const DEVICE_ONLY = new Set([
	'airchess:sync',
	'airchess:sync-state',
	'airchess:review-queue',
	'airchess:accounts-checked'
]);
const backedUp = (k: string) => k.startsWith(LOCAL_PREFIX) && !DEVICE_ONLY.has(k);

export type BackupFile = {
	app: 'AirChess';
	format: number;
	exportedAt: string;
	tables: Record<string, Record<string, unknown>[]>;
	local: Record<string, string>;
};

export type ImportResult = { added: number; updated: number; keptNewer: number; skipped: string[] };

export async function makeBackup(): Promise<BackupFile> {
	const tables: BackupFile['tables'] = {};
	for (const table of db.tables) {
		tables[table.name] = await table.toArray();
	}
	const local: Record<string, string> = {};
	for (let i = 0; i < localStorage.length; i++) {
		const k = localStorage.key(i);
		if (k && backedUp(k)) local[k] = localStorage.getItem(k) ?? '';
	}
	return {
		app: 'AirChess',
		format: BACKUP_FORMAT,
		exportedAt: new Date().toISOString(),
		tables,
		local
	};
}

export function backupFileName(now = new Date()): string {
	const d = now.toISOString().slice(0, 10);
	return `airchess-backup-${d}.airchess.json`;
}

export class BackupError extends Error {}

export function parseBackup(text: string): BackupFile {
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		throw new BackupError('This file is not an AirChess backup (it is not valid JSON).');
	}
	const b = data as Partial<BackupFile>;
	if (!b || b.app !== 'AirChess' || typeof b.format !== 'number' || typeof b.tables !== 'object') {
		throw new BackupError('This file is not an AirChess backup.');
	}
	if (b.format > BACKUP_FORMAT) {
		throw new BackupError(
			'This backup was made by a newer version of AirChess. Reload the page to update, then try again.'
		);
	}
	return { local: {}, exportedAt: '', ...b } as BackupFile;
}

type Decision = 'add' | 'update' | 'keep';

/** Imported records never silently replace newer ones already on this device. */
export function decide(
	existing: { updatedAt?: number } | undefined,
	incoming: { updatedAt?: number }
): Decision {
	if (!existing) return 'add';
	return (incoming.updatedAt ?? 0) > (existing.updatedAt ?? 0) ? 'update' : 'keep';
}

export async function importBackup(backup: BackupFile): Promise<ImportResult> {
	const result: ImportResult = { added: 0, updated: 0, keptNewer: 0, skipped: [] };
	const known = new Map(db.tables.map((t) => [t.name, t]));

	await db.transaction('rw', db.tables, async () => {
		for (const [name, rows] of Object.entries(backup.tables)) {
			const table = known.get(name);
			if (!table || !Array.isArray(rows)) {
				result.skipped.push(name);
				continue;
			}
			const keyPath = table.schema.primKey.keyPath as string;
			for (const row of rows) {
				const key = row[keyPath] as string | undefined;
				if (typeof key !== 'string') continue;
				const existing = (await table.get(key)) as { updatedAt?: number } | undefined;
				const d = decide(existing, row as { updatedAt?: number });
				if (d === 'keep') {
					result.keptNewer++;
					continue;
				}
				await table.put(row);
				if (d === 'add') result.added++;
				else result.updated++;
			}
		}
	});

	for (const [k, v] of Object.entries(backup.local ?? {})) {
		if (backedUp(k) && typeof v === 'string') localStorage.setItem(k, v);
	}
	return result;
}

/** Removes every AirChess record and preference from this browser. */
export async function deleteEverything(): Promise<void> {
	await db.transaction('rw', db.tables, async () => {
		for (const table of db.tables) await table.clear();
	});
	const keys: string[] = [];
	for (let i = 0; i < localStorage.length; i++) {
		const k = localStorage.key(i);
		if (k?.startsWith(LOCAL_PREFIX)) keys.push(k);
	}
	keys.forEach((k) => localStorage.removeItem(k));
}

export function downloadJson(data: unknown, filename: string) {
	const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
