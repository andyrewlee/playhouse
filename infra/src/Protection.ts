import * as Alchemy from "alchemy"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"

/** The stage `bun run deploy` and `bun run destroy` name: the site families use. */
export const PRODUCTION_STAGE = "production"

/** "off" lets the production stage be taken down with everything in it. */
export const PROTECT_ENV = "PLAYHOUSE_PROTECT"

export const isProtected = (stage: string) =>
	Config.String(PROTECT_ENV).pipe(
		Config.withDefault(""),
		Config.map((setting) => stage === PRODUCTION_STAGE && setting !== "off"),
	)

/**
 * A plan that would delete or replace one of these on the production stage is refused as a whole,
 * `destroy` included. What holds the families has to have it: the server's Worker, whose Durable
 * Objects go when it goes.
 */
export const protectInProduction = Alchemy.RemovalPolicy.protect(
	Effect.flatMap(Effect.service(Alchemy.Stage), isProtected).pipe(Effect.orDie),
)
