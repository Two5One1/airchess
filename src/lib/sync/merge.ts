/**
 * The rules for combining a record from another device with this device's copy.
 * The newer edit wins. A copy that has not changed here since the last sync always takes
 * the incoming version, so a device with a clock that runs slow still receives updates.
 */
export type Decision = 'apply' | 'delete' | 'keep';

export function decide(
	local: { updatedAt?: number } | undefined,
	/** Hash of this device's copy now. */
	localHash: string | undefined,
	/** Hash of this device's copy as it was after the last sync. */
	syncedHash: string | undefined,
	remoteUpdatedAt: number,
	remoteDeleted: boolean
): Decision {
	const unchangedHere = local !== undefined && localHash === syncedHash;
	const localIsOlder = (local?.updatedAt ?? 0) <= remoteUpdatedAt;
	if (remoteDeleted) {
		if (!local) return 'keep';
		return unchangedHere || localIsOlder ? 'delete' : 'keep';
	}
	if (!local || unchangedHere || localIsOlder) return 'apply';
	return 'keep';
}

/** These stay on the device: a sign-in token, and working state that belongs to one screen. */
const LOCAL_ONLY_KEYS = new Set(['lichess:token', 'analyse:session', 'play:current']);

export function syncsKey(key: string): boolean {
	return !LOCAL_ONLY_KEYS.has(key);
}
