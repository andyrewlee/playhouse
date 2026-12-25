/** What a family's store needs of a database: a Durable Object's own SQLite, or bun's in tests. */
export type Bind = string | number | null | ArrayBuffer

export interface Sql {
	readonly all: (query: string, ...binds: ReadonlyArray<Bind>) => ReadonlyArray<unknown>
	readonly run: (query: string, ...binds: ReadonlyArray<Bind>) => void
	/** Everything `work` does, or none of it. */
	readonly atomically: <A>(work: () => A) => A
}

interface Storage {
	readonly sql: {
		readonly exec: (
			query: string,
			...binds: Array<Bind>
		) => { readonly toArray: () => ReadonlyArray<unknown> }
	}
	readonly transactionSync: <A>(work: () => A) => A
}

export const sqlOf = (storage: Storage): Sql => ({
	all: (query, ...binds) => storage.sql.exec(query, ...binds).toArray(),
	run: (query, ...binds) => {
		storage.sql.exec(query, ...binds)
	},
	atomically: (work) => storage.transactionSync(work),
})

/**
 * Each step runs once, in order, for the life of a family's database. Add steps at the end; never
 * change one that has shipped.
 */
const STEPS: ReadonlyArray<ReadonlyArray<string>> = [
	[
		`CREATE TABLE kids (id TEXT PRIMARY KEY, name TEXT NOT NULL, level TEXT NOT NULL,
			interests TEXT NOT NULL, notes TEXT NOT NULL, position INTEGER NOT NULL) STRICT`,
		`CREATE TABLE edits (kid TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, edit TEXT NOT NULL,
			PRIMARY KEY (kid, kind, id)) STRICT, WITHOUT ROWID`,
		`CREATE TABLE history (n INTEGER PRIMARY KEY AUTOINCREMENT, kid TEXT NOT NULL, at TEXT NOT NULL,
			kind TEXT NOT NULL, id TEXT NOT NULL, summary TEXT NOT NULL, by_agent TEXT, before TEXT) STRICT`,
		"CREATE INDEX history_by_kid ON history (kid, n)",
		`CREATE TABLE agents (id TEXT PRIMARY KEY, client TEXT NOT NULL, may_write INTEGER NOT NULL,
			connected_at TEXT NOT NULL, last_used_at TEXT) STRICT`,
		`CREATE TABLE pictures (name TEXT PRIMARY KEY, label TEXT NOT NULL, type TEXT NOT NULL,
			bytes BLOB NOT NULL, version INTEGER NOT NULL) STRICT`,
		`CREATE TABLE state (kid TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL,
			PRIMARY KEY (kid, key)) STRICT, WITHOUT ROWID`,
		`CREATE TABLE attempts (kid TEXT NOT NULL, id TEXT NOT NULL, at TEXT NOT NULL, skill TEXT NOT NULL,
			row TEXT NOT NULL, PRIMARY KEY (kid, id)) STRICT`,
		"CREATE INDEX attempts_by_time ON attempts (kid, at)",
		`CREATE TABLE code (only INTEGER PRIMARY KEY CHECK (only = 1), digest TEXT NOT NULL,
			expires INTEGER NOT NULL, tries INTEGER NOT NULL) STRICT`,
		`CREATE TABLE code_sent (at INTEGER NOT NULL) STRICT`,
	],
	["CREATE TABLE zone (only INTEGER PRIMARY KEY CHECK (only = 1), name TEXT NOT NULL) STRICT"],
	["CREATE TABLE ended (only INTEGER PRIMARY KEY CHECK (only = 1), at INTEGER NOT NULL) STRICT"],
	[
		// sign-ins ended one by one, each by when it was made; and when all of them were
		"CREATE TABLE signed_out (since INTEGER PRIMARY KEY) STRICT",
		"CREATE TABLE all_signed_out (only INTEGER PRIMARY KEY CHECK (only = 1), at INTEGER NOT NULL) STRICT",
	],
	[
		// several codes at once, each for the browser that asked; and who asked, for counting
		"DROP TABLE code",
		"DROP TABLE code_sent",
		`CREATE TABLE code (digest TEXT NOT NULL, browser TEXT NOT NULL, expires INTEGER NOT NULL,
			tries INTEGER NOT NULL) STRICT`,
		"CREATE TABLE code_sent (at INTEGER NOT NULL, asker TEXT NOT NULL, known INTEGER NOT NULL) STRICT",
	],
]

export const migrate = (sql: Sql): void => {
	sql.run("CREATE TABLE IF NOT EXISTS steps (n INTEGER PRIMARY KEY) STRICT")
	const done = sql.all("SELECT n FROM steps").length
	STEPS.slice(done).forEach((step, i) =>
		sql.atomically(() => {
			for (const statement of step) sql.run(statement)
			sql.run("INSERT INTO steps (n) VALUES (?)", done + i + 1)
		}),
	)
}
