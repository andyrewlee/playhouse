import * as Cloudflare from "@alchemy.run/cloudflare"
import { customDomain } from "@playhouse/infra/CustomDomain"
import { mailFrom } from "@playhouse/infra/Mail"
import { protectInProduction } from "@playhouse/infra/Protection"
import { headersFile } from "@playhouse/infra/SecurityHeaders"
import { emailOf } from "@playhouse/family/api"
import { LIMITS } from "@playhouse/door/Limits"
import { COMPATIBILITY_DATE } from "@playhouse/server/CompatibilityDate"
import PlayhouseServerLive from "@playhouse/server/PlayhouseServer"
import { PlayhouseServer } from "@playhouse/server/Server"
import * as Alchemy from "alchemy"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

/**
 * Playhouse on Cloudflare: three Workers, one of them public.
 *
 *   App     the library, the printables, sign-in and /api, at the one public address
 *   Door    agents: MCP and its OAuth, handed its paths by App
 *   Server  the families, each in a Durable Object of its own
 *
 * The stack's name is the identity of every resource in it: another spelling makes a second, empty
 * deployment beside the first.
 */
export default Alchemy.Stack(
	"playhouse",
	{
		providers: Cloudflare.providers(),
		state: Layer.unwrap(
			Effect.gen(function* () {
				const context = yield* Alchemy.AlchemyContext
				return context.dev ? Alchemy.localState() : Cloudflare.state()
			}),
		),
	},
	Effect.gen(function* () {
		const { dev } = yield* Alchemy.AlchemyContext
		const domain = yield* customDomain
		// who a local run is signed in as; a deployment asks who signs in
		const owner = yield* Config.String("PLAYHOUSE_OWNER_EMAIL").pipe(
			Config.withDefault("parent@example.com"),
			Config.map((email) => emailOf(email) ?? "parent@example.com"),
		)
		const port = yield* Config.Port("PLAYHOUSE_PORT").pipe(Config.withDefault(1360))
		const from = yield* mailFrom

		// the families themselves: their objects go with this worker, so it is never removed by accident
		const server = yield* PlayhouseServer.pipe(
			Effect.provide(PlayhouseServerLive),
			protectInProduction,
		)
		// agents waiting for their parent, and the door's clients, grants and tokens (hashed)
		const oauth = yield* Cloudflare.KV.Namespace("OAuth").pipe(protectInProduction)
		const secret = yield* Alchemy.Random("SessionSecret").pipe(protectInProduction)
		const limits = {
			SIGN_IN_LIMIT: Cloudflare.RateLimit("SIGN_IN_LIMIT", LIMITS.SIGN_IN_LIMIT),
			CALL_LIMIT: Cloudflare.RateLimit("CALL_LIMIT", LIMITS.CALL_LIMIT),
			FAMILY_LIMIT: Cloudflare.RateLimit("FAMILY_LIMIT", LIMITS.FAMILY_LIMIT),
		}

		const door = yield* Cloudflare.Worker("Door", {
			main: "apps/door/src/Door.worker.ts",
			env: { SERVER: server, OAUTH_KV: oauth, ...limits },
			compatibility: { date: COMPATIBILITY_DATE, flags: ["global_fetch_strictly_public"] },
			observability: { enabled: true, logs: { enabled: true, invocationLogs: false } },
			workersDev: false,
		})

		const app = yield* Cloudflare.Website.EffectUI("App", {
			...domain,
			rootDir: "apps/app",
			main: "worker.ts",
			compatibility: { date: COMPATIBILITY_DATE },
			observability: { enabled: true, logs: { enabled: true, invocationLogs: false } },
			env: {
				SERVER: server,
				DOOR: door,
				OAUTH_KV: oauth,
				SESSION_SECRET: secret.text,
				...limits,
				...(dev ? { LOCAL_PERSON: owner } : {}),
				...(from === undefined
					? {}
					: {
							MAIL_FROM: from,
							MAIL: Cloudflare.Email.SendEmail("MAIL", { allowedSenderAddresses: [from] }),
						}),
			},
			assets: {
				notFoundHandling: "single-page-application",
				runWorkerFirst: ["/*", "!/assets/*", "!/printables/*"],
				headers: headersFile(),
			},
			// PLAYHOUSE_PORT moves it when another project has this one
			dev: { port },
		})
		return { app: app.url.as<string>() }
	}),
)
