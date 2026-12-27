/**
 * What the app, the door and the server say to each other: the headers that name who is calling,
 * the paths, and the shapes of the answers. The app's worker and the door each name the caller
 * after their own check; the server has no public address, so nobody else can.
 */
import { LEVEL_NAMES } from "@playhouse/curriculum"
import * as Schema from "effect/Schema"
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

/** Every header that claims something about the caller starts with this. */
export const CLAIM_PREFIX = "x-playhouse-"
/** The signed-in parent's email. */
export const PERSON_HEADER = `${CLAIM_PREFIX}person`
/** The connected agent's id, on a call through the door. */
export const AGENT_HEADER = `${CLAIM_PREFIX}agent`
/** Where the app is, for links in an agent's answers. */
export const APP_URL_HEADER = `${CLAIM_PREFIX}app-url`
/** The time zone the parent's app is in, so an agent far away knows what day it is for the family. */
export const ZONE_HEADER = `${CLAIM_PREFIX}zone`
/**
 * When the parent signed in, in milliseconds. It is also the sign-in's name: the family's own object
 * keeps which have ended, by signing out or because the account was deleted since.
 */
export const SIGNED_IN_HEADER = `${CLAIM_PREFIX}signed-in`
/** On a 401 from the server: the agent's sign-in has ended, so the door ends its grant. */
export const SIGNED_OUT_HEADER = `${CLAIM_PREFIX}signed-out`

export const MCP_PATH = "/mcp"
export const CONNECT_PATH = "/internal/connect"
/**
 * Asks for a sign-in code (`AskCode`), and proves one (`ProveCode`). Reached by the app's worker only,
 * which scrambles all it sends, so the family's object can read back no code, browser or address.
 */
export const CODE_PATH = "/internal/code"
export const PROVE_PATH = "/internal/prove"
/** Ends a parent's sign-in, or every one they have. Reached by the app's worker only. */
export const SIGN_OUT_PATH = "/internal/sign-out"
/** Whether a parent's sign-in still counts. Reached by the app's worker only. */
export const STILL_PATH = "/internal/still"
/** Asks the door to end every agent's sign-in for a parent. Reached by the app's worker only. */
export const FORGET_PATH = "/internal/forget"

/** Said beside every place a parent or an agent can write about a child, or add a picture. */
export const KEEP_OUT = "Don't put a child's last name, birthdate or photo here."

/** Takes off everything a caller could use to claim to be someone. */
export const dropClaims = (headers: Headers): void => {
	for (const name of Array.from(headers.keys()))
		if (name.toLowerCase().startsWith(CLAIM_PREFIX)) headers.delete(name)
}

/**
 * An email as it is kept: one spelling for each address. Plain letters only, because it travels in a
 * header, which may keep another alphabet's letters as different ones: two people as one.
 */
export const Email = Schema.String.check(
	Schema.isMaxLength(254),
	Schema.isPattern(/^[a-z0-9.!#$%&*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/u),
)
export const emailOf = (value: unknown): string | undefined => {
	if (typeof value !== "string") return undefined
	const email = value.trim().toLowerCase()
	return Schema.is(Email)(email) ? email : undefined
}

export { LEVEL_NAMES }

export const LEVELS = ["k1", "k2", "k3", "g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8"] as const
export const Level = Schema.Literals(LEVELS)
export type Level = typeof Level.Type

const KidName = Schema.String.check(Schema.isPattern(/\S/u), Schema.isMaxLength(40))
const Interests = Schema.Array(Schema.String.check(Schema.isMaxLength(60))).check(
	Schema.isMaxLength(20),
)
const Notes = Schema.String.check(Schema.isMaxLength(2000))

export const Kid = Schema.Struct({
	id: Schema.String,
	/** What the family calls them: a first name or a nickname, nothing more. */
	name: Schema.String,
	level: Level,
	interests: Schema.Array(Schema.String),
	notes: Schema.String,
	/** Lessons, units and levels changed for them. */
	changes: Schema.Finite,
})
export type Kid = typeof Kid.Type

export const NewKid = Schema.Struct({
	name: KidName,
	level: Level,
	interests: Schema.optionalKey(Interests),
})
export const KidChange = Schema.Struct({
	name: Schema.optionalKey(KidName),
	level: Schema.optionalKey(Level),
	interests: Schema.optionalKey(Interests),
	notes: Schema.optionalKey(Notes),
})

export const Agent = Schema.Struct({
	id: Schema.String,
	/** What the app called itself when it signed in. */
	client: Schema.String,
	mayWrite: Schema.Boolean,
	connectedAt: Schema.String,
	lastUsedAt: Schema.NullOr(Schema.String),
})
export type Agent = typeof Agent.Type

export const Picture = Schema.Struct({
	name: Schema.String,
	label: Schema.String,
	version: Schema.Finite,
})
export type Picture = typeof Picture.Type

/** Everything the app draws about the family. */
export const Family = Schema.Struct({
	person: Schema.String,
	kids: Schema.Array(Kid),
	agents: Schema.Array(Agent),
	pictures: Schema.Array(Picture),
})
export type Family = typeof Family.Type

export const Change = Schema.Struct({
	at: Schema.String,
	/** A part of the course, what is kept about the kid, or one of the family's pictures. */
	kind: Schema.Literals(["lesson", "unit", "level", "kid", "picture"]),
	id: Schema.String,
	title: Schema.String,
	summary: Schema.String,
	by: Schema.NullOr(Schema.String),
	/** The latest change to something that still differs from the course, so it can be put back. */
	stands: Schema.Boolean,
})
export type Change = typeof Change.Type

/** Who is signed in, and where agents connect. */
export const Me = Schema.Struct({
	person: Schema.NullOr(Schema.String),
	/** The MCP address to give an agent. */
	mcp: Schema.String,
})
export type Me = typeof Me.Type

/** What the app keeps of a kid between devices, by name; each is JSON as the app wrote it. */
export const STATE_KEYS = [
	"settings",
	"attempts",
	"played",
	"done",
	"progress",
	"warmup",
	"selfcheck",
	"fluency",
	"log",
	"compare",
	"facts",
] as const
export type StateKey = (typeof STATE_KEYS)[number]
export const isStateKey = (key: string): key is StateKey =>
	(STATE_KEYS as ReadonlyArray<string>).includes(key)

export const Connect = Schema.Struct({
	agent: Schema.String.check(Schema.isPattern(/^agent_[0-9a-f]{32}$/u)),
	client: Schema.String.check(Schema.isMaxLength(200)),
	mayWrite: Schema.Boolean,
})

/** Something the family asked for that can't be done, in words for the person. */
export class Refused extends Schema.TaggedError<Refused, { readonly brand: unique symbol }>()(
	"Refused",
	{ message: Schema.String },
	{ httpApiStatus: 400 },
) {}

/** The account was deleted after this device signed in: nothing is read or kept for it any more. */
export class AccountDeleted extends Schema.TaggedError<
	AccountDeleted,
	{ readonly brand: unique symbol }
>()("AccountDeleted", { message: Schema.String }, { httpApiStatus: 410 }) {}

/** `browser` is the one asking: only it can use the code, or use up the code's tries. */
export const AskCode = Schema.Struct({
	digest: Schema.NonEmptyString,
	browser: Schema.NonEmptyString,
	/** Where it asks from. */
	address: Schema.NonEmptyString,
	/** Whether this parent has signed in with this browser before. */
	known: Schema.Boolean,
})
export type AskCode = typeof AskCode.Type
export const ProveCode = Schema.Struct({
	digest: Schema.NonEmptyString,
	browser: Schema.NonEmptyString,
})
export type ProveCode = typeof ProveCode.Type

/** This sign-in was ended: here with a copy of it still about, or from another device for all of them. */
export class SignInEnded extends Schema.TaggedError<
	SignInEnded,
	{ readonly brand: unique symbol }
>()("SignInEnded", { message: Schema.String }, { httpApiStatus: 401 }) {}

/** Deleting the account takes the parent's own email, typed out: a slip or a stray request has none. */
export const DeleteFamily = Schema.Struct({ confirm: Schema.String })
export const confirmsDelete = (given: unknown, person: string): boolean =>
	Schema.is(DeleteFamily)(given) && emailOf(given.confirm) === person
export const NOT_CONFIRMED =
	"Nothing was deleted. Type the email you signed in with to delete it all."

/** A kid's version of the course: the edits themselves, and a mark that moves when they do. */
export const Version = Schema.Struct({
	mark: Schema.String,
	edits: Schema.Json,
	pictures: Schema.Array(Picture),
})

const kid = { kid: Schema.String }

/** What the app asks of the family's own store, after its worker has named the parent. */
export class FamilyGroup extends HttpApiGroup.make("family", { topLevel: true }).add(
	HttpApiEndpoint.get("family", "/api/family", {
		success: Family,
		error: [AccountDeleted, SignInEnded],
	}),
	/** Everything kept about the family, for good. */
	HttpApiEndpoint.delete("deleteFamily", "/api/family", {
		payload: DeleteFamily,
		error: Refused,
	}),
	HttpApiEndpoint.post("addKid", "/api/kids", {
		payload: NewKid,
		success: Schema.Struct({ ...Family.fields, addedKid: Schema.String }),
		error: Refused,
	}),
	HttpApiEndpoint.patch("updateKid", "/api/kids/:kid", {
		params: kid,
		payload: KidChange,
		success: Family,
		error: Refused,
	}),
	HttpApiEndpoint.delete("removeKid", "/api/kids/:kid", {
		params: kid,
		success: Family,
		error: Refused,
	}),
	HttpApiEndpoint.get("version", "/api/kids/:kid/version", {
		params: kid,
		success: Version,
		error: Refused,
	}),
	HttpApiEndpoint.get("changes", "/api/kids/:kid/changes", {
		params: kid,
		success: Schema.Array(Change),
		error: Refused,
	}),
	HttpApiEndpoint.post("undo", "/api/kids/:kid/undo", {
		params: kid,
		// when the newest change the parent sees was made: another one since is not undone unseen
		query: { seen: Schema.optional(Schema.String) },
		success: Schema.Array(Change),
		error: Refused,
	}),
	HttpApiEndpoint.post("revert", "/api/kids/:kid/revert", {
		params: kid,
		payload: Schema.Struct({ id: Schema.String }),
		success: Schema.Array(Change),
		error: Refused,
	}),
	HttpApiEndpoint.get("state", "/api/kids/:kid/state", {
		params: kid,
		success: Schema.Record(Schema.String, Schema.Json),
		error: Refused,
	}),
	HttpApiEndpoint.put("putState", "/api/kids/:kid/state/:key", {
		params: { ...kid, key: Schema.Literals(STATE_KEYS) },
		payload: Schema.Struct({
			value: Schema.Json,
			/** The parent cleared this on purpose: keep this copy alone, and don't join it with the server's. */
			replace: Schema.optionalKey(Schema.Literal(true)),
		}),
		error: Refused,
	}),
	HttpApiEndpoint.delete("disconnect", "/api/agents/:agent", {
		params: { agent: Schema.String },
		success: Family,
	}),
) {}

export class FamilyApi extends HttpApi.make("playhouse").add(FamilyGroup) {}
