import * as Cloudflare from "@alchemy.run/cloudflare"
import { PERSON_HEADER } from "@playhouse/family/api"
import * as Effect from "effect/Effect"
import * as Headers from "effect/http/Headers"
import { HttpServerRequest } from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Option from "effect/Option"
import { COMPATIBILITY_DATE } from "./CompatibilityDate.ts"
import { FamilyRoom } from "./FamilyRoom.ts"
import { PlayhouseServer } from "./Server.ts"

/**
 * The one way in to the families' objects. It has no public address: the app's worker and the door
 * reach it, each after its own check has named the parent in the request's headers. Each family has
 * its own object, so nothing one family does can read or touch another's.
 */
export default PlayhouseServer.make(
	{
		main: import.meta.url,
		workersDev: false,
		compatibility: { date: COMPATIBILITY_DATE, flags: ["nodejs_compat"] },
		// the course's files, for this worker alone: it asks for them itself and serves none
		assets: { directory: "apps/server/dist", runWorkerFirst: true, notFoundHandling: "none" },
	},
	Effect.gen(function* () {
		const rooms = yield* FamilyRoom
		return {
			fetch: Effect.gen(function* () {
				const request = yield* HttpServerRequest
				const person = Option.getOrUndefined(Headers.get(request.headers, PERSON_HEADER))
				if (person === undefined || person === "")
					return HttpServerResponse.jsonUnsafe({ error: "Signed out" }, { status: 401 })
				return yield* rooms.getByName(person).fetch(request).pipe(Effect.orDie)
			}),
		}
	}).pipe(
		Effect.provide(
			// a log of each request would hold the parent's email, which its headers carry
			Cloudflare.Telemetry({ logs: { invocationLogs: false } }),
		),
	),
)
