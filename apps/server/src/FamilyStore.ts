import { storedText, jsonText } from "@playhouse/family/storage"
import type { CatchUp, FamilyEdits } from "@playhouse/curriculum"
import {
	catchUpOf,
	emptyFamily,
	stampSettings,
	SUBJECTS_APART,
	subjectLevelsOf,
} from "@playhouse/curriculum"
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
import { LEVEL_NAMES } from "@playhouse/family/api"
import { familyPicturesIn, NotSaved } from "@playhouse/family/session"
import type { EditStore, OwnerEdit, OwnerKind, SavedChange } from "@playhouse/family/store"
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

/** What a change to a kid replaced: only the parts it touched. */
type KidBefore = Partial<Pick<Kid, "name" | "level" | "interests" | "notes">> & {
	readonly subjects?: SubjectLevels
	readonly timers?: boolean
	readonly catchUp?: SubjectLevels
}
const CATCH_UP = ["math", "extraMath", "reading"] as const
type SubjectLevels = Readonly<Record<string, unknown>>
/** Of `had`, what `next` changes, so that undoing it leaves the rest as it has become. Null: it had none. */
const changedIn = (
	had: SubjectLevels,
	next: SubjectLevels,
	names: ReadonlyArray<string>,
): SubjectLevels =>
	Object.fromEntries(
		names.filter((each) => had[each] !== next[each]).map((each) => [each, had[each] ?? null]),
	)
/** `now` with what a change replaced put back. */
const withBack = (now: SubjectLevels, was: SubjectLevels): SubjectLevels =>
	Object.fromEntries(Object.entries({ ...now, ...was }).filter(([, value]) => value !== null))
/** A picture as history keeps it. */
interface PictureBefore {
	readonly label: string
	readonly type: string
	readonly base64: string
}
/** What history keeps a picture's changes under, for they are every kid's. */
const EVERY_KID = ""
/** How long what was replaced about a kid, or in a picture, can be put back. */
const DAYS_KEPT = 30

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
	/** Something was kept that has to go later: `forgetOld` is due at `keptUntil`. */
	readonly keptMore?: (() => void) | undefined
}

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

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
		return row === undefined ? undefined : (JSON.parse(jsonText(row.value)) as unknown)
	}

	const putState = (kid: string, key: StateKey, value: unknown, replace = false) => {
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
		// Eleven years of checks exceed the 2 MB row limit even without any retakes.
		const history = key === "progress" || key === "log"
		if (history && text.length > 12_000_000)
			throw new NotSaved("That is more than Playhouse can keep for one child.")
		const stored = history ? storedText(text) : text
		if (new TextEncoder().encode(stored).length > 1_900_000)
			throw new NotSaved("That is more than Playhouse can keep for one child.")
		sql.run(
			`INSERT INTO state (kid, key, value) VALUES (?, ?, ?)
			ON CONFLICT (kid, key) DO UPDATE SET value = excluded.value`,
			kid,
			key,
			stored,
		)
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

	/** A kid's changes with those to the family's pictures, newest first. */
	const recent = (kid: string, most: number): ReadonlyArray<SavedChange & { readonly n: number }> =>
		rows<SavedChange & { readonly n: number }>(
			`SELECT n, at, kind, id, summary, by_agent AS "by" FROM history
			WHERE kid IN (?, ?) ORDER BY n DESC LIMIT ?`,
			kid,
			EVERY_KID,
			most,
		)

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

	/**
	 * Lets go what is kept only for a time: what was replaced about a kid or in a picture, for 30 days,
	 * and who asked for a sign-in code, for an hour.
	 */
	const forgetOld = () => {
		const now = source.now().getTime()
		sql.run(
			"DELETE FROM history WHERE kind IN ('kid', 'picture') AND at <= ?",
			new Date(now - DAYS_KEPT * DAY).toISOString(),
		)
		sql.run("DELETE FROM code_sent WHERE at <= ?", now - 60 * MINUTE)
		sql.run("DELETE FROM code WHERE expires <= ?", now)
	}
	/** When the next of those is due to go, or undefined when there is nothing to wait for. */
	const keptUntil = (): number | undefined => {
		const replaced = rows<{ at: string | null }>(
			"SELECT min(at) AS at FROM history WHERE kind IN ('kid', 'picture')",
		)[0]?.at
		const asked = rows<{ at: number | null }>("SELECT min(at) AS at FROM code_sent")[0]?.at
		const due = [
			...(replaced ? [Date.parse(replaced) + DAYS_KEPT * DAY] : []),
			// a code is good for ten minutes, so it has gone by then too
			...(asked ? [asked + 60 * MINUTE] : []),
		]
		return due.length === 0 ? undefined : Math.min(...due)
	}

	const remember = (kid: string, change: SavedChange, before: object | null) => {
		sql.run(
			"INSERT INTO history (kid, at, kind, id, summary, by_agent, before) VALUES (?, ?, ?, ?, ?, ?, ?)",
			kid,
			change.at,
			change.kind,
			change.id,
			change.summary,
			change.by,
			before === null ? null : JSON.stringify(before),
		)
		sql.run(
			`DELETE FROM history WHERE kid = ?1 AND n NOT IN
				(SELECT n FROM history WHERE kid = ?1 ORDER BY n DESC LIMIT ?2)`,
			kid,
			MOST.history,
		)
		keepNewest(kid, ["history", "before", "n"], MOST_LETTERS.history)
		forgetOld()
		source.keptMore?.()
	}
	const timeNow = () => source.now().toISOString()

	const writeKid = (id: string, next: Pick<Kid, "name" | "level" | "interests" | "notes">) =>
		sql.run(
			"UPDATE kids SET name = ?, level = ?, interests = ?, notes = ? WHERE id = ?",
			next.name,
			next.level,
			JSON.stringify(next.interests),
			next.notes,
			id,
		)

	/** The grades of a kid's subjects, kept where the app's own Settings page keeps them. */
	const subjectsOf = (kid: string): SubjectLevels =>
		(stateOf(kid, "settings") as { setup?: { subjects?: SubjectLevels } } | undefined)?.setup
			?.subjects ?? {}
	/** How the family is catching this kid up, kept there too. */
	const catchUpFor = (kid: Kid): CatchUp =>
		catchUpOf(
			kid.level,
			subjectLevelsOf(kid.level, subjectsOf(kid.id)).math,
			(stateOf(kid.id, "settings") as { setup?: { catchUp?: unknown } } | undefined)?.setup
				?.catchUp,
		)
	/** Whether this kid's work may have a clock on it: yes unless the family turned that off. */
	const timersOf = (kid: string): boolean =>
		(stateOf(kid, "settings") as { timers?: unknown } | undefined)?.timers !== false

	/** Changes the kid's settings from here, noting when, so no device's older copy undoes it. */
	const changeSettings = (kid: string, patch: Readonly<Record<string, unknown>>) => {
		const before = (stateOf(kid, "settings") ?? {}) as object
		const after = stampSettings(before, { ...before, ...patch }, source.now().getTime())
		putState(kid, "settings", after, true)
	}
	const writeSetup = (
		kid: string,
		patch: { readonly subjects?: SubjectLevels; readonly catchUp?: CatchUp | SubjectLevels },
	) => {
		const settings = stateOf(kid, "settings") as { setup?: object } | undefined
		changeSettings(kid, { setup: { ...settings?.setup, ...patch } })
	}

	const pictureRow = (name: string) =>
		rows<PictureBytes>("SELECT label, type, bytes FROM pictures WHERE name = ?", name)[0]
	const writePicture = (name: string, picture: PictureBytes) => {
		if (
			pictureRow(name) === undefined &&
			count("SELECT count(*) AS n FROM pictures") >= MOST.pictures
		)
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
	}
	/** Takes a picture away, unless some kid's lesson or unit still shows it. */
	const dropPicture = (name: string) => {
		for (const kid of kids()) {
			const { lessons, units } = edits(kid.id)
			for (const [kind, owners] of Object.entries({ lesson: lessons, unit: units })) {
				const used = Object.entries(owners).find(([, edit]) =>
					familyPicturesIn(edit).includes(name),
				)
				if (used !== undefined)
					throw new NotSaved(
						`${kid.name}'s ${kind} ${used[0]} still shows the picture "${name}". Change that first.`,
					)
			}
		}
		sql.run("DELETE FROM pictures WHERE name = ?", name)
	}
	const pictureBefore = (name: string): PictureBefore | null => {
		const had = pictureRow(name)
		return had === undefined
			? null
			: {
					label: had.label,
					type: had.type,
					base64: btoa(
						Array.from(new Uint8Array(had.bytes), (byte) => String.fromCharCode(byte)).join(""),
					),
				}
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
				remember(kid, entry, entry.before)
			}),
		recent: (most) => recent(kid, most),
		undo: () =>
			sql.atomically(() => {
				const last = recent(kid, 1)[0]
				if (last === undefined) return null
				const kept = rows<{ before: string | null }>(
					"SELECT before FROM history WHERE n = ?",
					last.n,
				)[0]?.before
				const before = kept === null || kept === undefined ? null : (JSON.parse(kept) as unknown)
				if (last.kind === "kid") {
					const { subjects, timers, catchUp, ...was } = before as KidBefore
					writeKid(kid, { ...kidOf(kid), ...was })
					if (subjects !== undefined)
						writeSetup(kid, { subjects: withBack(subjectsOf(kid), subjects) })
					if (catchUp !== undefined)
						writeSetup(kid, { catchUp: withBack({ ...catchUpFor(kidOf(kid)) }, catchUp) })
					if (timers !== undefined) changeSettings(kid, { timers })
				} else if (last.kind === "picture") {
					const was = before as PictureBefore | null
					if (was === null) dropPicture(last.id)
					else
						writePicture(last.id, {
							...was,
							bytes: Uint8Array.from(atob(was.base64), (c) => c.charCodeAt(0)).buffer,
						})
				} else put(kid, last.kind, last.id, before as OwnerEdit | null)
				sql.run("DELETE FROM history WHERE n = ?", last.n)
				return last
			}),
	})

	/** Changes what is kept about a kid, and remembers what was there. */
	const updateKid = (
		id: string,
		{
			subjects,
			timers,
			catchUp,
			...change
		}: typeof KidChange.Type & {
			readonly subjects?: SubjectLevels
			readonly timers?: boolean
			readonly catchUp?: CatchUp
		},
		by: string | null = null,
	) =>
		sql.atomically(() => {
			const kid = kidOf(id)
			const next = {
				name: (change.name ?? kid.name).trim(),
				level: change.level ?? kid.level,
				interests: (change.interests ?? kid.interests)
					.map((each) => each.trim())
					.filter((each) => each !== ""),
				notes: (change.notes ?? kid.notes).trim(),
			}
			const had = subjectsOf(kid.id)
			const caught = catchUpFor(kid)
			const before: KidBefore = {
				...(next.name === kid.name ? {} : { name: kid.name }),
				...(next.level === kid.level ? {} : { level: kid.level }),
				...(JSON.stringify(next.interests) === JSON.stringify(kid.interests)
					? {}
					: { interests: kid.interests }),
				...(next.notes === kid.notes ? {} : { notes: kid.notes }),
				...(subjects === undefined || SUBJECTS_APART.every((each) => subjects[each] === had[each])
					? {}
					: { subjects: changedIn(had, subjects, SUBJECTS_APART) }),
				...(timers === undefined || timers === timersOf(kid.id) ? {} : { timers: !timers }),
				...(catchUp === undefined || CATCH_UP.every((each) => catchUp[each] === caught[each])
					? {}
					: { catchUp: changedIn({ ...caught }, { ...catchUp }, CATCH_UP) }),
			}
			const what = [
				before.name !== undefined && "the name",
				before.level !== undefined &&
					`the level from ${LEVEL_NAMES[kid.level]} to ${LEVEL_NAMES[next.level]}`,
				before.interests !== undefined && "what they like",
				before.notes !== undefined && "the notes",
				before.subjects !== undefined && "a subject's grade",
				before.catchUp !== undefined && "how they catch up",
				before.timers !== undefined && `timers to ${timers ? "on" : "off"}`,
			].filter((each) => each !== false)
			if (what.length === 0) return
			writeKid(kid.id, next)
			if (before.subjects !== undefined && subjects !== undefined) writeSetup(kid.id, { subjects })
			if (before.catchUp !== undefined && catchUp !== undefined) writeSetup(kid.id, { catchUp })
			if (before.timers !== undefined) changeSettings(kid.id, { timers })
			const summary = `Changed ${what.join(", ")}`
			remember(kid.id, { at: timeNow(), kind: "kid", id: kid.id, summary, by }, before)
		})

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
		forgetOld,
		keptUntil,
		subjectsOf,
		catchUpFor,
		timersOf,
		changeSettings,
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
			sql.run("DELETE FROM signed_out WHERE since < ?", source.now().getTime() - 91 * DAY)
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
			const edited = rows<{ kind: OwnerKind; id: string; at: string | null }>(
				"SELECT kind, id, edit ->> '$.updatedAt' AS at FROM edits WHERE kid = ? ORDER BY at DESC",
				kid,
			)
			const standing = new Set(edited.map(({ kind, id }) => `${kind} ${id}`))
			const now = edits(kid)
			const labels = new Map(pictures().map(({ name, label }) => [name, label]))
			const { name } = kidOf(kid)
			const latest = recent(kid, 100)
			const listed = new Set(latest.map(({ kind, id }) => `${kind} ${id}`))
			// changed too long ago to be among them, and still to be put back
			const older = edited
				.filter(({ kind, id }) => !listed.has(`${kind} ${id}`))
				.map(({ kind, id, at }) => ({
					at: at ?? new Date(0).toISOString(),
					kind,
					id,
					summary: "Changed",
					by: null,
				}))
			return [...latest, ...older].map(({ at, kind, id, summary, by }) => ({
				at,
				kind,
				id,
				// as the lesson is called now, which may be the change itself
				title:
					kind === "kid"
						? `About ${name}`
						: kind === "picture"
							? (labels.get(id) ?? id)
							: ((kind === "lesson" ? now.lessons[id]?.title : now.units[id]?.title) ??
								titles.get(id) ??
								id),
				// the title says which; agents get the id in the same words
				summary: summary.replace(new RegExp(` (?:of|for|in) ${RegExp.escape(id)}`), ""),
				by,
				stands: standing.delete(`${kind} ${id}`),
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
		picture: pictureRow,
		/** The family's pictures that these pages or screens name, by name. */
		picturesIn: (shown: unknown) =>
			new Map(
				[...new Set(familyPicturesIn(shown))].flatMap((name) => {
					const kept = pictureRow(name)
					return kept === undefined
						? []
						: [[name, { type: kept.type, bytes: new Uint8Array(kept.bytes) }] as const]
				}),
			),
		putPicture: (name: string, picture: PictureBytes, by: string | null) =>
			sql.atomically(() => {
				const before = pictureBefore(name)
				writePicture(name, picture)
				const summary = `${before === null ? "Added" : "Replaced"} the picture "${name}"`
				remember(EVERY_KID, { at: timeNow(), kind: "picture", id: name, summary, by }, before)
			}),
		removePicture: (name: string, by: string | null) =>
			sql.atomically(() => {
				const before = pictureBefore(name)
				dropPicture(name)
				const summary = `Took away the picture "${name}"`
				remember(EVERY_KID, { at: timeNow(), kind: "picture", id: name, summary, by }, before)
			}),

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
					(row) => [row.key, JSON.parse(jsonText(row.value))],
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
		putState,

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
				forgetOld()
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
				source.keptMore?.()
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
