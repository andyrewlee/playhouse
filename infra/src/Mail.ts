import * as Config from "effect/Config"
import * as Schema from "effect/Schema"

/**
 * The address sign-in codes come from, read from the environment at deploy time: an address on a
 * domain added to Cloudflare Email Sending, or "", unset or "none" for a site nobody signs in to.
 */
export const MAIL_ENV = "PLAYHOUSE_MAIL_FROM"
export const NO_MAIL = "none"

/** A bare address: Cloudflare compares it with the sender the app's worker is allowed. */
export const MailAddress = Schema.String.check(
	Schema.isMaxLength(254),
	Schema.isPattern(
		/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/,
	),
)
const Setting = Schema.Union([Schema.Literal(""), Schema.Literal(NO_MAIL), MailAddress])

export const mailFrom = Config.schema(Setting, MAIL_ENV).pipe(
	Config.withDefault("" as const),
	Config.map((setting) => (setting === "" || setting === NO_MAIL ? undefined : setting)),
)
