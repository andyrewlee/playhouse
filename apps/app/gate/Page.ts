/** The plain pages the worker writes itself: signing in, and allowing an agent. No script runs on them. */

export const escape = (value: string) =>
	value.replaceAll(/[&<>"']/gu, (c) => `&#${c.charCodeAt(0)};`)

// Colors are the kit's own (packages/uicontext), written out: these pages load no stylesheet.
const STYLE = `
	:root { color-scheme: light dark; font-family: Inter, system-ui, sans-serif; }
	body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: light-dark(#fafafa, #09090b); color: light-dark(#18181b, #fafafa); }
	main { box-sizing: border-box; width: min(400px, calc(100vw - 32px)); background: light-dark(#fff, #18181b); border: 1px solid light-dark(#e4e4e7, #27272a); border-radius: 10px; padding: 24px; }
	h1 { font-size: 16px; font-weight: 600; margin: 0 0 12px; }
	p, label { font-size: 14px; line-height: 1.5; color: light-dark(#52525b, #a1a1aa); }
	p { margin: 0 0 12px; }
	a { color: inherit; }
	strong { color: light-dark(#18181b, #fafafa); font-weight: 600; }
	.warn { border-radius: 8px; padding: 10px 12px; background: light-dark(#fffbeb, #291f0a); color: light-dark(#7a4b00, #f3c26b); }
	.choice { display: flex; gap: 10px; align-items: flex-start; margin: 0 0 10px; }
	.field { display: block; margin: 0 0 12px; }
	.field input { box-sizing: border-box; display: block; width: 100%; margin-top: 6px; font: inherit; font-size: 16px; padding: 8px 10px; border-radius: 6px; border: 1px solid light-dark(#d4d4d8, #3f3f46); background: transparent; color: light-dark(#18181b, #fafafa); }
	.row { display: flex; gap: 8px; justify-content: flex-end; margin-top: 20px; }
	form + p { margin: 16px 0 0; }
	button { font: inherit; font-size: 14px; border-radius: 6px; min-height: 36px; padding: 0 14px; border: 1px solid light-dark(#d4d4d8, #3f3f46); background: transparent; color: inherit; cursor: pointer; }
	button.main { background: light-dark(#7a2248, #dd90ae); border-color: transparent; color: light-dark(#fff, #18181b); }
	:focus-visible { outline: 2px solid light-dark(#7a2248, #dd90ae); outline-offset: 2px; }
`

export const page = (
	status: number,
	title: string,
	body: string,
	extra: Readonly<Record<string, string>> = {},
): Response =>
	new Response(
		`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} · Playhouse</title>
<style>${STYLE}</style>
<main>${body}</main>
</html>`,
		{
			status,
			headers: {
				"content-type": "text/html; charset=utf-8",
				"cache-control": "no-store",
				// an answered form is sent on to the agent's own address, so a form may lead off this site
				"content-security-policy":
					"default-src 'none'; style-src 'unsafe-inline'; form-action 'self' http: https:; frame-ancestors 'none'; base-uri 'none'",
				"x-frame-options": "DENY",
				"x-content-type-options": "nosniff",
				"referrer-policy": "same-origin",
				...extra,
			},
		},
	)

/** A form post from this site's own page: browsers say so on every POST. */
export const fromThisSite = (request: Request): boolean => {
	const site = request.headers.get("sec-fetch-site")
	return (
		(site === null || site === "same-origin") &&
		request.headers.get("origin") === new URL(request.url).origin
	)
}

/** One cookie's value, if the browser sent it. */
export const cookieIn = (request: Request, name: string): string | undefined =>
	(request.headers.get("cookie") ?? "")
		.split(";")
		.map((each) => each.trim())
		.find((each) => each.startsWith(`${name}=`))
		?.slice(name.length + 1)

/** A form's field as text; a file or nothing is no text. */
export const textIn = (form: FormData, name: string): string => {
	const value = form.get(name)
	return typeof value === "string" ? value : ""
}
