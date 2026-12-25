/** The app's client for what the server declares about the signed-in family (@playhouse/family/api). */
import { FamilyApi, Me } from "@playhouse/family/api"
import { Context, Effect, Layer, Schema } from "effect"
import { FetchHttpClient, HttpClient, type HttpClientError, HttpClientResponse } from "effect/http"
import { HttpApiClient } from "effect/http-api"

export class FamilyClient extends Context.Service<
	FamilyClient,
	HttpApiClient.ForApi<typeof FamilyApi> & {
		/** Who is signed in, and where agents connect. */
		readonly me: Effect.Effect<Me, HttpClientError.HttpClientError | Schema.SchemaError>
		readonly signOut: Effect.Effect<void, HttpClientError.HttpClientError>
		/** Ends the parent's sign-in on every device. */
		readonly signOutEverywhere: Effect.Effect<void, HttpClientError.HttpClientError>
	}
>()("playhouse/FamilyClient") {
	static readonly layer = Layer.effect(
		FamilyClient,
		Effect.gen(function* () {
			const api = yield* HttpApiClient.make(FamilyApi)
			const http = yield* HttpClient.HttpClient
			// a sign-out that the server didn't take is none
			const post = (path: string) =>
				HttpClient.filterStatusOk(http).post(path).pipe(Effect.asVoid, Effect.scoped)
			return {
				...api,
				me: http
					.get("/api/me")
					.pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(Me)), Effect.scoped),
				signOut: post("/api/sign-out"),
				signOutEverywhere: post("/api/sign-out-everywhere"),
			}
		}),
	).pipe(Layer.provide(FetchHttpClient.layer))
}

/** What went wrong, for the person: the server's own words when it refused, plain ones otherwise. */
export const wordsFor = (error: unknown): string =>
	Schema.is(Schema.TaggedStruct("Refused", { message: Schema.String }))(error)
		? error.message
		: "That didn't reach Playhouse. Check your connection and try again."
