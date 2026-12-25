import type { FamilyEdits } from "@playhouse/curriculum"
import { emptyFamily } from "@playhouse/curriculum"
import type {
	Agent,
	AskCode,
	Change,
	Family,
	Kid,
	KidChange,
	Level,
	NewKid,
	Picture,
	ProveCode,
	StateKey,
} from "@playhouse/family/api"
import { familyPicturesIn, NotSaved } from "@playhouse/family/session"
import type { EditStore, HistoryEntry, OwnerEdit, OwnerKind } from "@playhouse/family/store"
import { mergeWork } from "@playhouse/family/work"
import type { Bind, Sql } from "./Sql.ts"

/** The most of each a family may keep: far past real use, and it bounds what a loop can write. */
const MOST = { kids: 12, pictures: 200, agents: 50, history: 500, attempts: 20_000 } as const
/**
 * The most letters of each for one kid. A browser keeps 5 million in all, and a kid's own version has
 * to fit there with their work, so lessons open offline.
 */
const MOST_LETTERS = { edits: 3_000_000, history: 10_000_000, attempts: 12_000_000 } as const

interface KidRow {
	readonly id: string
	readonly name: string
	readonly level: Level
	readonly interests: string
	readonly notes: string
	readonly changes: number
}

export interface PictureBytes {
	readonly label: string
	readonly type: string
	readonly bytes: ArrayBuffer
}

interface AttemptRow {
	readonly attempt_id: string
	readonly skill_id: string
	readonly timestamp: string
	readonly [field: string]: unknown
}
const isAttempt = (value: unknown): value is AttemptRow =>
	typeof value === "object" &&
	value !== null &&
	["attempt_id", "skill_id", "timestamp"].every(
		(field) => typeof (value as Record<string, unknown>)[field] === "string",
	) &&
	// a real one is under a thousand letters
	JSON.stringify(value).length <= 10_000

/** Where a family's own words come from: an id, and the time. */
export interface Source {
	readonly newId: () => string
	readonly now: () => Date
}

const MINUTE = 60_000

/** One family's kids, changes, agents and pictures, in its own database. */
export const makeFamilyStore = (sql: Sql, person: string, source: Source) => {
	const rows = <A>(query: string, ...binds: ReadonlyArray<Bind>) =>
		sql.all(query, ...binds) as ReadonlyArray<A>
	const count = (query: string, ...binds: ReadonlyArray<Bind>) =>
		rows<{ readonly n: number }>(query, ...binds)[0]?.n ?? 0

	const kids = (): ReadonlyArray<Kid> =>
		rows<KidRow>(
			`SELECT id, name, level, interests, notes,
				(SELECT count(*) FROM edits WHERE edits.kid = kids.id) AS changes
			FROM kids ORDER BY position`,
		).map((row) => ({ ...row, interests: JSON.parse(row.interests) as Array<string> }))

	/** The kid an agent or the app means: by id, by name, or the only one there is. */
	const kidOf = (asked: string | undefined): Kid => {
		const all = kids()
		if (all.length === 0)
			throw new NotSaved("This family has no kids yet. The parent adds one in the app, under Kids.")
		const wanted = asked?.trim().toLowerCase() ?? ""
		if (wanted === "") {
			if (all.length === 1) return all[0]!
			throw new NotSaved(`Say which kid: ${all.map((kid) => kid.name).join(", ")}.`)
		}
		const byId = all.find((kid) => kid.id === wanted)
		if (byId !== undefined) return byId
		const named = all.filter((kid) => kid.name.toLowerCase() === wanted)
		if (named.length === 1) return named[0]!
		throw new NotSaved(
			named.length > 1
				? `More than one kid is called ${asked}. Give the id: ${named.map((kid) => kid.id).join(", ")}.`
				: `There is no kid called "${asked}". Kids: ${all.map((kid) => kid.name).join(", ")}.`,
		)
	}

	/** What the app keeps of a kid under a key, or undefined. */
	const stateOf = (kid: string, key: string): unknown => {
		const row = rows<{ value: string }>(
			"SELECT value FROM state WHERE kid = ? AND key = ?",
			kid,
			key,
		)[0]
		return row === undefined ? undefined : (JSON.parse(row.value) as unknown)
	}

	const pictures = (): ReadonlyArray<Picture> =>
		rows<Picture>("SELECT name, label, version FROM pictures ORDER BY name")

	const edits = (kid: string): FamilyEdits => {
		const all = emptyFamily()
		const levels: Record<string, unknown> = {}
		for (const row of rows<{ kind: OwnerKind; id: string; edit: string }>(
			"SELECT kind, id, edit FROM edits WHERE kid = ? ORDER BY kind, id",
			kid,
		)) {
			const into = row.kind === "lesson" ? all.lessons : row.kind === "unit" ? all.units : levels
			Object.assign(into, { [row.id]: JSON.parse(row.edit) })
		}
		return Object.keys(levels).length > 0
			? { ...all, levels: levels as NonNullable<FamilyEdits["levels"]> }
			: all
	}

	const put = (kid: string, kind: OwnerKind, id: string, edit: OwnerEdit | null) => {
		if (edit === null) {
			sql.run("DELETE FROM edits WHERE kid = ? AND kind = ? AND id = ?", kid, kind, id)
			return
		}
		const text = JSON.stringify(edit)
		// a row holds 2 MB at most, and no lesson comes near this
		if (text.length > 500_000) throw new NotSaved("That is too much for one lesson, unit or level.")
		sql.run(
			`INSERT INTO edits (kid, kind, id, edit) VALUES (?, ?, ?, ?)
			ON CONFLICT (kid, kind, id) DO UPDATE SET edit = excluded.edit`,
			kid,
			kind,
			id,
			text,
		)
	}

	const recent = (
		kid: string,
		most: number,
	): ReadonlyArray<HistoryEntry & { readonly n: number }> =>
		rows<{
			n: number
			at: string
			kind: OwnerKind
			id: string
			summary: string
			by_agent: string | null
			before: string | null
		}>("SELECT * FROM history WHERE kid = ? ORDER BY n DESC LIMIT ?", kid, most).map((row) => ({
			n: row.n,
			at: row.at,
			kind: row.kind,
			id: row.id,
			summary: row.summary,
			by: row.by_agent,
			before: row.before === null ? null : (JSON.parse(row.before) as OwnerEdit),
		}))

	/** Lets the oldest of a kid's rows go, once the newer ones are more than `most` letters. */
	const keepNewest = (
		kid: string,
		[table, column, order]:
			| readonly ["history", "before", "n"]
			| readonly ["attempts", "row", "at"],
		most: number,
	) =>
		sql.run(
			`DELETE FROM ${table} WHERE rowid IN (SELECT id FROM (
				SELECT rowid AS id, sum(length(${column})) OVER (ORDER BY ${order} DESC, rowid DESC) AS letters
				FROM ${table} WHERE kid = ?1) WHERE letters > ?2)`,
			kid,
			most,
		)

	/** Whether a sign-in made at this time still counts, and if not, why. */
	const signIn = (since: number): "on" | "deleted" | "ended" => {
		const at = (table: "ended" | "all_signed_out") =>
			rows<{ at: number }>(`SELECT at FROM ${table}`)[0]?.at ?? -1
		if (!(since > at("ended"))) return "deleted"
		return since > at("all_signed_out") &&
			count("SELECT count(*) AS n FROM signed_out WHERE since = ?", since) === 0
			? "on"
			: "ended"
	}

	/** One kid's version of the course, as a session reads and writes it. */
	const editStore = (kid: string): EditStore => ({
		read: () => edits(kid),
		save: (kind, id, next, entry) =>
			sql.atomically(() => {
				// they may have been removed while a change was being checked
				kidOf(kid)
				put(kid, kind, id, next)
				const size = (edit: OwnerEdit | null) => (edit === null ? 0 : JSON.stringify(edit).length)
				if (
					size(next) > size(entry.before) &&
					count("SELECT sum(length(edit)) AS n FROM edits WHERE kid = ?", kid) > MOST_LETTERS.edits
				)
					throw new NotSaved(
						"Not saved: this child's own version is as big as a browser can keep. Put back lessons they have finished with revert, then try again.",
					)
				sql.run(
					"INSERT INTO history (kid, at, kind, id, summary, by_agent, before) VALUES (?, ?, ?, ?, ?, ?, ?)",
					kid,
					entry.at,
					kind,
					id,
					entry.summary,
					entry.by,
					entry.before === null ? null : JSON.stringify(entry.before),
				)
				sql.run(
					`DELETE FROM history WHERE kid = ?1 AND n NOT IN
						(SELECT n FROM history WHERE kid = ?1 ORDER BY n DESC LIMIT ?2)`,
					kid,
					MOST.history,
				)
				keepNewest(kid, ["history", "before", "n"], MOST_LETTERS.history)
			}),
		recent: (most) => recent(kid, most),
		undo: () =>
			sql.atomically(() => {
				const last = recent(kid, 1)[0]
				if (last === undefined) return null
				put(kid, last.kind, last.id, last.before)
				sql.run("DELETE FROM history WHERE n = ?", last.n)
				return last
			}),
	})

	const updateKid = (id: string, change: typeof KidChange.Type) => {
		const kid = kidOf(id)
		const next = { ...kid, ...change }
		sql.run(
			"UPDATE kids SET name = ?, level = ?, interests = ?, notes = ? WHERE id = ?",
			next.name.trim(),
			next.level,
			JSON.stringify(next.interests.map((each) => each.trim()).filter((each) => each !== "")),
			next.notes.trim(),
			kid.id,
		)
	}

	return {
		family: (): Family => ({
			person,
			kids: [...kids()],
			agents: rows<{
				id: string
				client: string
				may_write: number
				connected_at: string
				last_used_at: string | null
			}>("SELECT * FROM agents ORDER BY connected_at DESC").map((row): Agent => ({
				id: row.id,
				client: row.client,
				mayWrite: row.may_write === 1,
				connectedAt: row.connected_at,
				lastUsedAt: row.last_used_at,
			})),
			pictures: [...pictures()],
		}),
		kidOf,
		editStore,
		edits,
		updateKid,

		addKid: (kid: typeof NewKid.Type) => {
			if (count("SELECT count(*) AS n FROM kids") >= MOST.kids)
				throw new NotSaved(`A family can have ${MOST.kids} kids here.`)
			const id = `kid_${source.newId()}`
			sql.run(
				`INSERT INTO kids (id, name, level, interests, notes, position)
				VALUES (?, ?, ?, ?, '', (SELECT coalesce(max(position), 0) + 1 FROM kids))`,
				id,
				kid.name.trim(),
				kid.level,
				JSON.stringify(kid.interests ?? []),
			)
			return id
		},

		/** Everything kept about a kid goes with them. */
		removeKid: (id: string) =>
			sql.atomically(() => {
				const kid = kidOf(id)
				sql.run("DELETE FROM kids WHERE id = ?", kid.id)
				for (const table of ["edits", "history", "state", "attempts"])
					sql.run(`DELETE FROM ${table} WHERE kid = ?`, kid.id)
			}),

		/**
		 * Everything about the family goes, and every sign-in ends. Only the time stays, so a device
		 * still signed in can't bring any of it back.
		 */
		deleteAll: () =>
			sql.atomically(() => {
				for (const table of [
					"kids",
					"edits",
					"history",
					"state",
					"attempts",
					"agents",
					"pictures",
					"code",
					"code_sent",
					"zone",
					"signed_out",
					"all_signed_out",
				])
					sql.run(`DELETE FROM ${table}`)
				sql.run("INSERT OR REPLACE INTO ended (only, at) VALUES (1, ?)", source.now().getTime())
			}),
		signIn,
		/** Ends the sign-in made at this time, so a copy of its cookie is worth nothing. */
		signOut: (since: number) => {
			if (signIn(since) !== "on") return
			// a sign-in from before this is over by itself
			sql.run(
				"DELETE FROM signed_out WHERE since < ?",
				source.now().getTime() - 91 * 24 * 60 * MINUTE,
			)
			sql.run("INSERT OR IGNORE INTO signed_out (since) VALUES (?)", since)
		},
		/** Ends every sign-in there is. Only one that still counts may ask. */
		signOutEverywhere: (since: number): boolean =>
			sql.atomically(() => {
				if (signIn(since) !== "on") return false
				sql.run("DELETE FROM signed_out")
				sql.run(
					"INSERT OR REPLACE INTO all_signed_out (only, at) VALUES (1, ?)",
					Math.max(since, source.now().getTime()),
				)
				return true
			}),

		changes: (kid: string, titles: ReadonlyMap<string, string>): ReadonlyArray<Change> => {
			// what still differs, each named once: by its latest change
			const standing = new Set(
				rows<{ id: string }>("SELECT id FROM edits WHERE kid = ?", kid).map((row) => row.id),
			)
			const now = edits(kid)
			return recent(kid, 100).map(({ at, kind, id, summary, by }) => ({
				at,
				kind,
				id,
				// as the lesson is called now, which may be the change itself
				title:
					(kind === "lesson" ? now.lessons[id]?.title : now.units[id]?.title) ??
					titles.get(id) ??
					id,
				// the title says which; agents get the id in the same words
				summary: summary.replace(new RegExp(` (?:of|for|in) ${RegExp.escape(id)}`), ""),
				by,
				stands: standing.delete(id),
			}))
		},

		// ---- agents

		connect: (agent: {
			readonly agent: string
			readonly client: string
			readonly mayWrite: boolean
		}) => {
			if (count("SELECT count(*) AS n FROM agents") >= MOST.agents)
				throw new NotSaved("Too many agents are connected. Disconnect one first.")
			sql.run(
				"INSERT INTO agents (id, client, may_write, connected_at) VALUES (?, ?, ?, ?)",
				agent.agent,
				agent.client.trim() || "An agent",
				agent.mayWrite ? 1 : 0,
				source.now().toISOString(),
			)
		},
		/** The agent, noted as used now; undefined once it is disconnected. */
		agentCalling: (
			id: string,
		): { readonly client: string; readonly mayWrite: boolean } | undefined => {
			const row = rows<{ client: string; may_write: number }>(
				"UPDATE agents SET last_used_at = ? WHERE id = ? RETURNING client, may_write",
				source.now().toISOString(),
				id,
			)[0]
			return row && { client: row.client, mayWrite: row.may_write === 1 }
		},
		disconnect: (id: string) => sql.run("DELETE FROM agents WHERE id = ?", id),

		// ---- pictures

		pictures,
		picture: (name: string) =>
			rows<PictureBytes>("SELECT label, type, bytes FROM pictures WHERE name = ?", name)[0],
		/** The family's pictures that these pages or screens name, by name. */
		picturesIn: (shown: unknown) =>
			new Map(
				[...new Set(familyPicturesIn(shown))].flatMap((name) => {
					const kept = rows<PictureBytes>(
						"SELECT label, type, bytes FROM pictures WHERE name = ?",
						name,
					)[0]
					return kept === undefined
						? []
						: [[name, { type: kept.type, bytes: new Uint8Array(kept.bytes) }] as const]
				}),
			),
		putPicture: (name: string, picture: PictureBytes) => {
			const known = count("SELECT count(*) AS n FROM pictures WHERE name = ?", name) > 0
			if (!known && count("SELECT count(*) AS n FROM pictures") >= MOST.pictures)
				throw new NotSaved(`A family can keep ${MOST.pictures} pictures. Remove one first.`)
			sql.run(
				`INSERT INTO pictures (name, label, type, bytes, version) VALUES (?, ?, ?, ?, ?)
				ON CONFLICT (name) DO UPDATE SET label = excluded.label, type = excluded.type,
					bytes = excluded.bytes, version = max(excluded.version, version + 1)`,
				name,
				picture.label,
				picture.type,
				picture.bytes,
				// the time, so a picture made again under an old name is never taken for the old one
				source.now().getTime(),
			)
		},
		removePicture: (name: string) => sql.run("DELETE FROM pictures WHERE name = ?", name),

		// ---- where the family is

		zone: (): string | undefined => rows<{ name: string }>("SELECT name FROM zone")[0]?.name,
		keepZone: (name: string) => {
			if (rows<{ name: string }>("SELECT name FROM zone")[0]?.name !== name)
				sql.run("INSERT OR REPLACE INTO zone (only, name) VALUES (1, ?)", name.slice(0, 80))
		},

		// ---- what the app keeps of a kid between devices

		state: (kid: string): Record<string, unknown> => {
			const all: Record<string, unknown> = Object.fromEntries(
				rows<{ key: string; value: string }>("SELECT key, value FROM state WHERE kid = ?", kid).map(
					(row) => [row.key, JSON.parse(row.value)],
				),
			)
			const attempts = rows<{ row: string }>(
				"SELECT row FROM attempts WHERE kid = ? ORDER BY at, rowid",
				kid,
			)
			return attempts.length === 0
				? all
				: { ...all, attempts: attempts.map((each) => JSON.parse(each.row) as unknown) }
		},
		putState: (kid: string, key: StateKey, value: unknown, replace = false) => {
			// answers are added one by one, so two devices never write over each other's
			if (key === "attempts") {
				const given = Array.isArray(value) ? value.filter(isAttempt) : []
				sql.atomically(() => {
					for (const row of given)
						sql.run(
							"INSERT OR IGNORE INTO attempts (kid, id, at, skill, row) VALUES (?, ?, ?, ?, ?)",
							kid,
							row.attempt_id,
							row.timestamp,
							row.skill_id,
							JSON.stringify(row),
						)
					sql.run(
						`DELETE FROM attempts WHERE kid = ?1 AND rowid NOT IN
							(SELECT rowid FROM attempts WHERE kid = ?1 ORDER BY at DESC LIMIT ?2)`,
						kid,
						MOST.attempts,
					)
					keepNewest(kid, ["attempts", "row", "at"], MOST_LETTERS.attempts)
				})
				return
			}
			// two devices and an agent all write, each from its own copy, so what is here and what comes are put together
			const text = JSON.stringify(replace ? value : mergeWork(key, stateOf(kid, key), value))
			// a row holds 2 MB at most, and ten full years of a school log come to less than this
			if (new TextEncoder().encode(text).length > 1_900_000)
				throw new NotSaved("That is more than Playhouse can keep for one child.")
			sql.run(
				`INSERT INTO state (kid, key, value) VALUES (?, ?, ?)
				ON CONFLICT (kid, key) DO UPDATE SET value = excluded.value`,
				kid,
				key,
				text,
			)
		},

		/** What a kid tried lately, by lesson: the newest first. */
		progress: (kid: string) =>
			rows<{ skill: string; answers: number; right: number; helped: number; last: string }>(
				`SELECT skill, count(*) AS answers,
					sum(row ->> '$.result' = 'correct' AND row ->> '$.hint_level' = 0) AS "right",
					sum(row ->> '$.hint_level' > 0) AS helped, max(at) AS last
				FROM attempts WHERE kid = ? AND coalesce(row ->> '$.practice', 0) = 0
				GROUP BY skill ORDER BY last DESC LIMIT 60`,
				kid,
			),

		/** The latest questions a kid didn't get at once, with what they chose first. */
		missed: (kid: string) =>
			rows<{ lesson: string; asked: string; chose: string; gotThere: string; when: string }>(
				`SELECT skill AS lesson, row ->> '$.asked' AS asked, row -> '$.chose' AS chose,
					CASE WHEN row ->> '$.result' = 'correct' THEN 'yes' ELSE 'not yet' END AS gotThere,
					at AS "when"
				FROM attempts WHERE kid = ? AND row -> '$.chose' IS NOT NULL
				ORDER BY at DESC LIMIT 25`,
				kid,
			),

		// ---- sign-in codes

		/**
		 * Keeps a new code, unless too many were asked for in the last hour: five from one address, or
		 * twenty from all of them together. A browser this parent has signed in with before is counted
		 * by itself instead, so strangers can't use up what the parent has. Codes already sent stay good.
		 */
		keepCode: ({ digest, browser, address, known }: AskCode): boolean =>
			sql.atomically(() => {
				const now = source.now().getTime()
				const asker = known ? browser : address
				sql.run("DELETE FROM code_sent WHERE at < ?", now - 60 * MINUTE)
				sql.run("DELETE FROM code WHERE expires <= ?", now)
				if (
					count(
						"SELECT count(*) AS n FROM code_sent WHERE asker = ? AND known = ?",
						asker,
						Number(known),
					) >= 5 ||
					(!known && count("SELECT count(*) AS n FROM code_sent WHERE known = 0") >= 20)
				)
					return false
				sql.run(
					"INSERT INTO code_sent (at, asker, known) VALUES (?, ?, ?)",
					now,
					asker,
					Number(known),
				)
				sql.run(
					"INSERT INTO code (digest, browser, expires, tries) VALUES (?, ?, ?, 0)",
					digest,
					browser,
					now + 10 * MINUTE,
				)
				return true
			}),
		/**
		 * Whether this is a code sent for this browser. Each works once, for ten minutes, and allows five
		 * tries, which only that browser can make.
		 */
		proveCode: ({ digest, browser }: ProveCode): boolean =>
			sql.atomically(() => {
				const open = rows<{ digest: string }>(
					"UPDATE code SET tries = tries + 1 WHERE browser = ? AND expires > ? AND tries < 5 RETURNING digest",
					browser,
					source.now().getTime(),
				)
				if (!open.some((code) => code.digest === digest)) return false
				sql.run("DELETE FROM code WHERE browser = ?", browser)
				return true
			}),
	}
}
export type FamilyStore = ReturnType<typeof makeFamilyStore>
