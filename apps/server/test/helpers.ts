import { Database } from "bun:sqlite"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import type { LevelId, PrintableSpec } from "@playhouse/curriculum"
import { renderPages } from "@playhouse/printables/draw-pages"
import type { OwnPictures } from "@playhouse/printables/own-pictures"
import { PERSON_HEADER, SIGNED_IN_HEADER } from "@playhouse/family/api"
import * as Effect from "effect/Effect"
import { HttpServerRequest } from "effect/http/HttpServerRequest"
import * as ServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import { makeCourses } from "../src/Courses.ts"
import { familyFetch } from "../src/FamilyRoom.ts"
import type { Sql } from "../src/Sql.ts"

const ROOT = join(import.meta.dir, "../../..")

/** The same three calls a Durable Object's storage gives, over a database in memory. */
export const memorySql = (): Sql => {
	const db = new Database(":memory:", { strict: true })
	return {
		all: (query, ...binds) => {
			const statement = db.query(query)
			const rows = statement.all(...(binds as Array<string>)) as Array<Record<string, unknown>>
			// a Durable Object gives a blob as an ArrayBuffer; bun gives a Uint8Array
			return rows.map((row) =>
				Object.fromEntries(
					Object.entries(row).map(([name, value]) => [
						name,
						value instanceof Uint8Array ? value.slice().buffer : value,
					]),
				),
			)
		},
		run: (query, ...binds) => {
			db.query(query).run(
				...(binds.map((bind) =>
					bind instanceof ArrayBuffer ? new Uint8Array(bind) : bind,
				) as Array<string>),
			)
		},
		atomically: (work) => db.transaction(work)(),
	}
}

export const courses = makeCourses({
	json: async (name) =>
		JSON.parse(await readFile(join(ROOT, "packages/content/generated/app", name), "utf8")),
})

export const files = {
	courses,
	screenTypes: async () => "the screen types",
	draw: async (
		level: LevelId,
		id: string,
		pages: PrintableSpec[],
		pictures: OwnPictures,
		title?: string,
	): Promise<Uint8Array> =>
		renderPages(level, await courses.pageName(level, id, title), pages, { pictures, seed: id }),
	coursePages: async () => ({ worksheets: [] }),
}

/** One family's object, asked as the server would ask it. */
export const family = async (person = "ada@example.com") => {
	let time = Date.parse("2026-12-14T10:00:00Z")
	let ids = 0
	const sql = memorySql()
	let wake: number | undefined
	const { fetch, alarm } = await Effect.runPromise(
		Effect.scoped(
			familyFetch(sql, files, {
				newId: () => `id${++ids}`,
				now: () => new Date(time),
				wakeAt: (at) => {
					wake = at
				},
			}),
		),
	)
	const ask = (
		path: string,
		method = "GET",
		body?: unknown,
		headers: Readonly<Record<string, string>> = {},
	): Promise<Response> =>
		Effect.runPromise(
			Effect.scoped(
				Effect.map(
					Effect.provideService(
						fetch,
						HttpServerRequest,
						ServerRequest.fromWeb(
							new Request(`https://playhouse.example${path}`, {
								method,
								headers: {
									[PERSON_HEADER]: person,
									// signed in just now, unless a test says otherwise
									[SIGNED_IN_HEADER]: String(time),
									"content-type": "application/json",
									...headers,
								},
								...(body === undefined ? {} : { body: JSON.stringify(body) }),
							}),
						),
					),
					(response) => HttpServerResponse.toWeb(response),
				),
			),
		)
	return {
		ask,
		json: async (path: string, method?: string, body?: unknown): Promise<any> =>
			(await ask(path, method, body)).json(),
		/** How many rows are left in each table that has any. */
		left: () =>
			Object.fromEntries(
				sql
					.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
					.map((table) => (table as { readonly name: string }).name)
					.map((name) => [name, sql.all(`SELECT * FROM ${name}`).length] as const)
					.filter(([, rows]) => rows > 0),
			),
		now: () => time,
		/** Time goes by with nobody there. */
		wait: (ms: number) => {
			time += ms
		},
		/** The same, with the object woken each time it asked to be. */
		sleep: async (ms: number) => {
			const until = time + ms
			while (wake !== undefined && wake <= until) {
				time = Math.max(time, wake)
				wake = undefined
				await Effect.runPromise(alarm())
			}
			time = until
		},
	}
}
