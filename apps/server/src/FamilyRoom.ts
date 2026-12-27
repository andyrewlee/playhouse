import * as Cloudflare from "@alchemy.run/cloudflare"
import {
	AccountDeleted,
	AskCode,
	AGENT_HEADER,
	APP_URL_HEADER,
	CODE_PATH,
	confirmsDelete,
	Connect,
	CONNECT_PATH,
	FamilyApi,
	MCP_PATH,
	NOT_CONFIRMED,
	PERSON_HEADER,
	PROVE_PATH,
	ProveCode,
	Refused,
	SIGN_OUT_PATH,
	SIGNED_IN_HEADER,
	SIGNED_OUT_HEADER,
	SignInEnded,
	STILL_PATH,
	ZONE_HEADER,
} from "@playhouse/family/api"
import { NotSaved } from "@playhouse/family/session"
import {
	familyRegistrations,
	INSTRUCTIONS,
	SERVER_NAME,
	SERVER_VERSION,
} from "@playhouse/family/tools"
import { McpProtocol, McpServer } from "effect/ai"
import * as Effect from "effect/Effect"
import * as Headers from "effect/http/Headers"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import { HttpServerRequest } from "effect/http/HttpServerRequest"
import { causeResponse } from "effect/http/HttpServerError"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import { HttpApiBuilder } from "effect/http-api"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import { courseFiles } from "./CourseFiles.ts"
import { openDesk } from "./FamilyDesk.ts"
import type { Caller } from "./FamilyDesk.ts"
import { makeFamilyStore } from "./FamilyStore.ts"
import type { Source } from "./FamilyStore.ts"
import { withOlderRevisions } from "./McpRevisions.ts"
import type { Sql } from "./Sql.ts"
import { migrate, sqlOf } from "./Sql.ts"

const PICTURE_PATH = /^\/api\/pictures\/([a-z0-9-]{1,40})$/u
const PAGES_PATH = /^\/api\/kids\/([a-z0-9_]{1,80})\/pages\/([a-z0-9-]{1,40})\.pdf$/u

const header = (name: string) =>
	Effect.map(Effect.serviceOption(HttpServerRequest), (request) =>
		Option.getOrUndefined(Option.flatMap(request, (each) => Headers.get(each.headers, name))),
	)

/** Asks the family's store; what it refuses comes back in words, and anything else is a defect. */
const asking = <A>(work: () => A | Promise<A>): Effect.Effect<A, Refused> =>
	Effect.promise(async (): Promise<Effect.Effect<A, Refused>> => {
		try {
			return Effect.succeed(await work())
		} catch (error) {
			if (error instanceof NotSaved) return Effect.fail(new Refused({ message: error.message }))
			throw error
		}
	}).pipe(Effect.flatten)

/** The course as this server reads it: its files, how pages are drawn, and the screen types. */
export type FamilyFiles = ReturnType<typeof courseFiles>

/**
 * Everything one family's object answers, over its own database. The parent is named by the app's
 * worker or the door before a request gets here; an agent by the door alone.
 */
export const familyFetch = (
	sql: Sql,
	files: FamilyFiles,
	source: Pick<Source, "newId" | "now"> & {
		/** Wakes the object at this time (its `alarm`), in place of any time asked for before. */
		readonly wakeAt: (time: number) => void
	},
) =>
	Effect.gen(function* () {
		migrate(sql)
		let waking: number | undefined
		const wakeWhenDue = () => {
			const due = store.keptUntil()
			if (due !== undefined && due !== waking) source.wakeAt((waking = due))
		}
		const kept: Source = {
			...source,
			// once the change it is part of is through
			keptMore: () => queueMicrotask(wakeWhenDue),
		}
		// the person is the object's own name, so any call may say it
		const storeFor = (person: string) => makeFamilyStore(sql, person, kept)
		const store = storeFor("")
		/** Lets go what has been kept long enough, and asks to be woken for the next. */
		const forget = () => {
			store.forgetOld()
			waking = undefined
			wakeWhenDue()
		}
		// what an object kept from before it could wake itself goes when the family is next here
		forget()
		const parts = { ...files, store, now: source.now }
		const deskFor = (caller: Caller) => openDesk(parts, caller)
		const parent = (appUrl = "") => deskFor({ by: null, mayWrite: true, appUrl })

		const family = Effect.map(header(PERSON_HEADER), (person) => storeFor(person ?? "").family())
		const changesOf = async (asked: string) => {
			const kid = store.kidOf(asked)
			const course = await files.courses.withLevelsOf([])
			const titles = new Map(
				course.levels.flatMap((level) => [
					[level.id, level.name] as const,
					...level.units.flatMap((unit) => [
						[unit.id, unit.title] as const,
						...unit.lessons.map((lesson) => [lesson.id, lesson.title] as const),
					]),
				]),
			)
			return store.changes(kid.id, titles)
		}

		const handlers = HttpApiBuilder.group(FamilyApi, "family", (each) =>
			each.handleAll({
				family: () => family,
				deleteFamily: ({ payload }) =>
					Effect.flatMap(header(PERSON_HEADER), (person) =>
						asking(() => {
							if (!confirmsDelete(payload, person ?? "")) throw new NotSaved(NOT_CONFIRMED)
							store.deleteAll()
						}),
					),
				addKid: ({ payload }) =>
					Effect.zipWith(
						asking(() => store.addKid(payload)),
						family,
						(addedKid, roster) => ({ ...roster, addedKid }),
					),
				updateKid: ({ params, payload }) =>
					Effect.andThen(
						asking(() => store.updateKid(params.kid, payload)),
						family,
					),
				removeKid: ({ params }) =>
					Effect.andThen(
						asking(() => store.removeKid(params.kid)),
						family,
					),
				version: ({ params }) =>
					asking(async () => {
						const kid = store.kidOf(params.kid)
						const version = { edits: store.edits(kid.id), pictures: [...store.pictures()] }
						const text = new TextEncoder().encode(JSON.stringify(version))
						const digest = await crypto.subtle.digest("SHA-256", text)
						const mark = Array.from(new Uint8Array(digest).subarray(0, 12), (byte) =>
							byte.toString(16).padStart(2, "0"),
						).join("")
						return {
							mark,
							edits: version.edits as unknown as Schema.Json,
							pictures: version.pictures,
						}
					}),
				changes: ({ params }) => asking(async () => [...(await changesOf(params.kid))]),
				undo: ({ params, query }) =>
					asking(async () => {
						;(await parent().session(params.kid, [], "write")).undo(query.seen)
						return [...(await changesOf(params.kid))]
					}),
				revert: ({ params, payload }) =>
					asking(async () => {
						;(await parent().session(params.kid, [payload.id], "write")).revert(payload.id)
						return [...(await changesOf(params.kid))]
					}),
				state: ({ params }) =>
					asking(() => store.state(store.kidOf(params.kid).id) as Record<string, Schema.Json>),
				putState: ({ params, payload }) =>
					asking(() =>
						store.putState(
							store.kidOf(params.kid).id,
							params.key,
							payload.value,
							payload.replace === true,
						),
					),
				disconnect: ({ params }) =>
					Effect.andThen(
						Effect.sync(() => store.disconnect(params.agent)),
						family,
					),
			}),
		)

		// who is calling is worked out on every call, so a disconnected agent stops at once
		const callersDesk = Effect.gen(function* () {
			const agent = yield* header(AGENT_HEADER)
			const appUrl = (yield* header(APP_URL_HEADER)) ?? ""
			const known = agent === undefined ? undefined : store.agentCalling(agent)
			if (known === undefined) return yield* Effect.fail({ problem: "This agent isn't connected." })
			return deskFor({ by: known.client, mayWrite: known.mayWrite, appUrl })
		})
		const services = HttpServer.layerServices
		const api = yield* HttpRouter.toHttpEffect(
			HttpApiBuilder.layer(FamilyApi).pipe(Layer.provide(handlers), Layer.provide(services)),
		)
		const mcp = yield* HttpRouter.toHttpEffect(
			familyRegistrations(callersDesk).pipe(
				Layer.provideMerge(
					McpServer.layerHttpRequestScoped({
						name: SERVER_NAME,
						version: SERVER_VERSION,
						instructions: INSTRUCTIONS,
						path: MCP_PATH,
						protocols: [McpProtocol.v2026_07_28],
					}),
				),
			),
		)

		const text = (status: number, body: string) => HttpServerResponse.text(body, { status })
		const field = (name: string) =>
			Effect.flatMap(HttpServerRequest, (request) =>
				request.json.pipe(
					Effect.map((body) => {
						const value =
							typeof body === "object" && body !== null
								? (body as Record<string, unknown>)[name]
								: undefined
						return typeof value === "string" ? value : ""
					}),
					Effect.orElseSucceed(() => ""),
				),
			)

		const fetch = Effect.gen(function* () {
			const request = yield* HttpServerRequest
			const path = new URL(request.url, "http://playhouse").pathname
			if (path === MCP_PATH) {
				const agent = yield* header(AGENT_HEADER)
				if (agent === undefined || store.agentCalling(agent) === undefined)
					// its parent disconnected it: the door ends its grant on this answer
					return HttpServerResponse.text("This agent is no longer connected.", {
						status: 401,
						headers: { [SIGNED_OUT_HEADER]: "agent" },
					})
				return yield* withOlderRevisions(mcp)
			}
			if (path === CODE_PATH) {
				const asked = yield* request.json.pipe(
					Effect.flatMap(Schema.decodeUnknownEffect(AskCode)),
					Effect.orElseSucceed(() => undefined),
				)
				if (asked === undefined) return text(400, "That isn't asking for a code")
				const kept = store.keepCode(asked)
				return text(kept ? 200 : 429, kept ? "Kept" : "Too many codes")
			}
			if (path === PROVE_PATH) {
				const given = yield* request.json.pipe(
					Effect.flatMap(Schema.decodeUnknownEffect(ProveCode)),
					Effect.orElseSucceed(() => undefined),
				)
				const proved = given !== undefined && store.proveCode(given)
				return text(proved ? 200 : 403, proved ? "Proved" : "Refused")
			}
			// everything else is asked by a parent signed in, on a device that may not know it is over
			const since = Number((yield* header(SIGNED_IN_HEADER)) ?? 0)
			if (path === SIGN_OUT_PATH) {
				if ((yield* field("which")) !== "all") store.signOut(since)
				else if (!store.signOutEverywhere(since)) return text(401, "This sign-in has ended")
				return text(200, "Signed out")
			}
			const signIn = store.signIn(since)
			if (signIn === "ended")
				return yield* HttpServerResponse.schemaJson(SignInEnded)(
					new SignInEnded({ message: "You were signed out. Sign in again." }),
					{ status: 401 },
				)
			if (signIn === "deleted")
				return yield* HttpServerResponse.schemaJson(AccountDeleted)(
					new AccountDeleted({
						message: "This account was deleted. Sign in again to start a new one.",
					}),
					{ status: 410 },
				)
			if (path === STILL_PATH) return text(200, "Signed in")
			if (path === CONNECT_PATH) {
				const asked = yield* request.json.pipe(
					Effect.flatMap(Schema.decodeUnknownEffect(Connect)),
					Effect.option,
				)
				if (Option.isNone(asked)) return text(400, "Refused")
				return yield* asking(() => store.connect(asked.value)).pipe(
					Effect.as(text(200, "Connected")),
					Effect.catch((refused) => Effect.succeed(text(403, refused.message))),
				)
			}
			// only the parent's own app says where the family is: an agent may be anywhere
			const zone = yield* header(ZONE_HEADER)
			if (zone !== undefined) store.keepZone(zone)
			const pictureName = PICTURE_PATH.exec(path)?.[1]
			if (pictureName !== undefined) {
				const picture = store.picture(pictureName)
				return picture === undefined
					? text(404, "Not found")
					: HttpServerResponse.uint8Array(new Uint8Array(picture.bytes), {
							contentType: picture.type,
							headers: {
								// the address carries the version, so what is there never changes
								"cache-control": "private, max-age=31536000, immutable",
								"content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
								"x-content-type-options": "nosniff",
							},
						})
			}
			const [, kid, id] = PAGES_PATH.exec(path) ?? []
			if (kid !== undefined && id !== undefined) {
				return yield* asking(async () => {
					const edits = store.edits(store.kidOf(kid).id)
					const pages = edits.lessons[id]?.worksheets ?? edits.units[id]?.pages
					const level = (await files.courses.levelIds()).find((each) => id.startsWith(`${each}-`))
					if (pages === undefined || level === undefined)
						throw new NotSaved("There are no pages of your own here.")
					const title = (edits.lessons[id] ?? edits.units[id])?.title
					try {
						return await files.draw(level, id, pages.pages, store.picturesIn(pages.pages), title)
					} catch (error) {
						// such as a picture taken away or changed since the page was made
						throw new NotSaved(
							`These pages can't be printed now: ${error instanceof Error ? error.message : String(error)}. Ask your agent to fix them, or put the ${edits.lessons[id] ? "lesson" : "unit"} back under Changes.`,
						)
					}
				}).pipe(
					Effect.map((pdf) =>
						HttpServerResponse.uint8Array(pdf, {
							contentType: "application/pdf",
							headers: { "cache-control": "private, no-store" },
						}),
					),
					Effect.catch((refused) => Effect.succeed(text(404, refused.message))),
				)
			}
			// a request that doesn't fit the API is answered as one, 400 or 404, and is no crash
			return yield* api.pipe(
				Effect.catchCause((cause) =>
					Effect.flatMap(causeResponse(cause), ([response, left]) =>
						response.status < 500
							? Effect.succeed(response)
							: Effect.as(Effect.logError("the family's object failed", left), response),
					),
				),
			)
		})
		return { fetch: Effect.orDie(fetch), alarm: () => Effect.sync(forget) }
	})

/**
 * One family's object: their kids, each kid's version of the course, their pictures and the agents
 * they connected, in its own SQLite. It is named by the parent's email.
 */
export class FamilyRoom extends Cloudflare.DurableObject<FamilyRoom>()(
	"FamilyRoom",
	Effect.map(
		Effect.all([
			Effect.service(Cloudflare.DurableObjectState),
			Effect.service(Cloudflare.WorkerEnvironment),
		]),
		([state, env]) =>
			familyFetch(sqlOf(state.raw.storage as never), courseFiles(env as never), {
				newId: () => crypto.randomUUID().replaceAll("-", ""),
				now: () => new Date(),
				wakeAt: (time) => void state.raw.storage.setAlarm(time),
			}).pipe(Effect.orDie),
	),
) {}
