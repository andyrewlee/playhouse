import * as Config from "effect/Config"
import * as Schema from "effect/Schema"

/**
 * The app's own hostname, read from the environment at deploy time: "" or unset (leave whatever
 * hostname is attached as it is), "none" (detach every custom hostname) or a hostname whose zone
 * is in the Cloudflare account you deploy to.
 */
export const DOMAIN_ENV = "PLAYHOUSE_DOMAIN"
export const DETACH_ALL = "none"

export const Hostname = Schema.String.check(
	Schema.isMaxLength(253),
	Schema.isPattern(
		/^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z][A-Za-z0-9-]{0,61}[A-Za-z0-9]$/,
	),
)
const Setting = Schema.Union([Schema.Literal(""), Schema.Literal(DETACH_ALL), Hostname])

/** Worker props for a setting: nothing, `domain: null` to detach, or `domain: <hostname>`. */
export const toDomain = (setting: typeof Setting.Type): { readonly domain?: string | null } =>
	setting === "" ? {} : { domain: setting === DETACH_ALL ? null : setting.toLowerCase() }

export const customDomain = Config.schema(Setting, DOMAIN_ENV).pipe(
	Config.withDefault("" as const),
	Config.map(toDomain),
)
