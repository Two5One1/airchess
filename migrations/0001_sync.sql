-- Sync storage. Every record is encrypted on the player's device before it arrives here,
-- so this database holds data that only someone with the sync code can read.

CREATE TABLE vaults (
	id TEXT PRIMARY KEY,
	-- SHA-256 of the access token derived from the sync code. The token itself is never stored.
	auth_hash TEXT NOT NULL,
	created_at INTEGER NOT NULL,
	updated_at INTEGER NOT NULL,
	-- Total size of this vault's records, for the per-vault limit.
	bytes INTEGER NOT NULL DEFAULT 0,
	-- Change counter: each stored record gets the next number, and devices ask for "everything
	-- after number N" to fetch what changed since their last sync.
	seq INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE records (
	vault TEXT NOT NULL,
	rid TEXT NOT NULL,
	data TEXT NOT NULL,
	updated_at INTEGER NOT NULL,
	deleted INTEGER NOT NULL DEFAULT 0,
	bytes INTEGER NOT NULL,
	seq INTEGER NOT NULL,
	PRIMARY KEY (vault, rid)
);

CREATE INDEX records_by_seq ON records (vault, seq, bytes);
