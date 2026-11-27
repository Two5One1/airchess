import { db } from '#lib/db.js';

const KEY = 'learn:progress';

/** Tasks finished per lesson, stored on this device. */
export type Progress = Record<string, number>;

export async function loadProgress(): Promise<Progress> {
	return ((await db.kv.get(KEY))?.value as Progress | undefined) ?? {};
}

export async function saveTaskDone(lessonId: string, tasksDone: number) {
	const p = await loadProgress();
	if ((p[lessonId] ?? 0) >= tasksDone) return;
	p[lessonId] = tasksDone;
	await db.kv.put({ key: KEY, value: p, updatedAt: Date.now() });
}

/** The sun token drawn on a square in "collect the suns" tasks. */
export const SUN_SVG =
	'<g><circle cx="50" cy="50" r="24" fill="rgb(242 179 61 / 0.28)"/><circle cx="50" cy="50" r="15" fill="#f2b33d" stroke="#a06c0e" stroke-width="3"/></g>';
