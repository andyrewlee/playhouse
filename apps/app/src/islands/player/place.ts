/**
 * Where a child is in a lesson, so a reload, a closed tab or a stop for a break doesn't send them back
 * to the first screen. Kept on this device, for the kid whose work is here and for the day only. A
 * place is dropped when it no longer fits: the screens were changed since, by the family's agent or a
 * new version of the course, or the lesson was marked done or set to be done again after it.
 */
import { Schema } from "effect"
import { fingerprint, PLACES_KEY, readDevice } from "../../account/Device"
import { keptRecord } from "../../engine/kept"
import { loadLog } from "../../engine/log"
import { dayOf } from "../../engine/mastery"
import { PlaceAt, RowInput, type PlaceKeeper } from "./Session"

/** What the player is told: whose place it keeps, and the one to open at. */
export const PlaceProps = Schema.Struct({
	id: Schema.String,
	/** A fingerprint of the screens: screens have no ids of their own. */
	screens: Schema.String,
	start: Schema.NullOr(PlaceAt),
	/** The session it was reached in, which goes on. */
	session: Schema.NullOr(Schema.String),
	/** A warm-up's answers before `start`: it is marked from all of them at its end. */
	rows: Schema.Array(RowInput),
})
export type PlaceProps = typeof PlaceProps.Type

const Kept = Schema.Struct({
	kid: Schema.NullOr(Schema.String),
	day: Schema.String,
	/** When it was kept, as an ISO string. */
	at: Schema.String,
	screens: Schema.String,
	place: PlaceAt,
	session: Schema.String,
	rows: Schema.Array(RowInput),
})
type Kept = typeof Kept.Type

const kidHere = () => readDevice()?.kid ?? null

/** Each kid has a place of their own in a lesson. */
const keyOf = (id: string) => `${kidHere() ?? ""}/${id}`

/** The places that still count: today's, of every kid in the family. */
const places = (now: string): Record<string, Kept> =>
	Object.fromEntries(
		Object.entries(keptRecord(PLACES_KEY, Schema.is(Kept))).filter(
			([, kept]) => kept.day === dayOf(now),
		),
	)

const write = (all: Readonly<Record<string, Kept>>): void => {
	try {
		if (Object.keys(all).length === 0) localStorage.removeItem(PLACES_KEY)
		else localStorage.setItem(PLACES_KEY, JSON.stringify(all))
	} catch {
		// Storage full or blocked: the lesson starts at its first screen next time.
	}
}

/** Whether the lesson was marked done, or to be done again, after this moment. */
const settledSince = (id: string, at: string): boolean =>
	loadLog().some((e) => (e.at ?? "") > at && e.key.replace(/^again:/u, "").split(":")[0] === id)

/** The place to open these screens at, if there is one that fits. */
export function placeFor(id: string, screens: ReadonlyArray<unknown>): PlaceProps {
	const print = fingerprint(JSON.stringify(screens))
	const kept = places(new Date().toISOString())[keyOf(id)]
	const fits =
		kept !== undefined &&
		kept.kid === kidHere() &&
		kept.screens === print &&
		kept.place.index <= screens.length &&
		!settledSince(id, kept.at)
	return {
		id,
		screens: print,
		start: fits ? kept.place : null,
		session: fits ? kept.session : null,
		rows: fits ? kept.rows : [],
	}
}

/** Keeps and clears one lesson's place. */
export const placeKeeper = ({ id, screens, start, session, rows }: PlaceProps): PlaceKeeper => ({
	start,
	session,
	rows,
	keep: (place, played, answers) => {
		const at = new Date().toISOString()
		const kept = {
			kid: kidHere(),
			day: dayOf(at),
			at,
			screens,
			place,
			session: played,
			rows: answers,
		}
		write({ ...places(at), [keyOf(id)]: kept })
	},
	clear: () => {
		const all = Object.entries(places(new Date().toISOString()))
		write(Object.fromEntries(all.filter(([key]) => key !== keyOf(id))))
	},
})
