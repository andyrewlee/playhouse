import { cookieIn } from "./Page.ts"
import { scramble } from "./Scramble.ts"

/**
 * Which browser is signing in. The cookie is a random name, so a code works only where it was asked
 * for and a stranger can't use up its tries. Once a parent has signed in, it also proves that they have,
 * so strangers asking for codes can't stop this browser from getting one. It says nothing of who they
 * are, and signs nobody in.
 */
const COOKIE = "__Host-playhouse-browser"
const HOUR = 3600
/** As long as browsers keep any cookie. */
const LONG = 400 * 86_400

export interface Browser {
	readonly id: string
	/** This parent has signed in with it before. */
	readonly known: boolean
	/** To be given again, so it lasts past the code. */
	readonly cookie: string
}

const cookieOf = (value: string) =>
	`${COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${value.includes(".") ? LONG : HOUR}`
const proofOf = (id: string, email: string, secret: string) =>
	scramble(`known:${email}:${id}`, secret)

export const newBrowser = (): Browser => {
	const id = crypto.randomUUID()
	return { id, known: false, cookie: cookieOf(id) }
}

export const browserIn = async (
	request: Request,
	email: string,
	secret: string,
): Promise<Browser | undefined> => {
	const value = cookieIn(request, COOKIE) ?? ""
	const [, id, proof] = /^([\da-f-]{36})(?:\.([\da-f]{64}))?$/u.exec(value) ?? []
	if (id === undefined) return undefined
	return { id, known: proof === (await proofOf(id, email, secret)), cookie: cookieOf(value) }
}

/** The cookie once this parent has signed in with it. */
export const browserCookie = async (id: string, email: string, secret: string) =>
	cookieOf(`${id}.${await proofOf(id, email, secret)}`)
