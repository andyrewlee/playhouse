import * as Alchemy from "alchemy"
import * as Effect from "effect/Effect"

export const PRODUCTION_STAGE = "production"

/** Resources on the production stage are kept when the stack is destroyed or a resource is dropped. */
export const protectInProduction = Alchemy.RemovalPolicy.protect(
	Effect.map(Effect.service(Alchemy.Stage), (stage) => stage === PRODUCTION_STAGE),
)
