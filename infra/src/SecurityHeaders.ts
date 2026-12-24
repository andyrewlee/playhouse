/**
 * Response headers for both sites. The lessons app loads nothing from other origins, keeps
 * progress in the browser and sends nothing anywhere, so the policy allows only its own origin.
 * Its offline service worker (sw.js) and web app manifest come from that origin too.
 */
export const contentSecurityPolicy = (scriptHashes: ReadonlyArray<string> = []): string =>
	[
		"default-src 'self'",
		["script-src 'self'", ...scriptHashes.map((hash) => `'sha256-${hash}'`)].join(" "),
		"style-src 'self' 'unsafe-inline'",
		"img-src 'self' data: blob:",
		// Recorded letter sounds play from blob: URLs made in the browser.
		"media-src 'self' data: blob:",
		"font-src 'self' data:",
		"connect-src 'self'",
		"worker-src 'self'",
		"manifest-src 'self'",
		"frame-src 'none'",
		"frame-ancestors 'none'",
		"object-src 'none'",
		"base-uri 'none'",
		"form-action 'none'",
	].join("; ")

export const CONTENT_SECURITY_POLICY = contentSecurityPolicy()

/** Base64 SHA-256 of an inline script, for a CSP `script-src` hash source. */
export const scriptHash = async (script: string): Promise<string> => {
	const digest = new Uint8Array(
		await crypto.subtle.digest("SHA-256", new TextEncoder().encode(script)),
	)
	return btoa(String.fromCodePoint(...digest))
}

/**
 * Browser features the sites may use. The microphone is allowed for the lessons app's own origin
 * only, so a grown-up can record the letter sounds (clips stay in the browser, never uploaded). So is
 * the camera, for moving games: pictures are looked at in the page and never kept or sent.
 */
export const PERMISSIONS_POLICY = [
	"camera=(self)",
	"microphone=(self)",
	"geolocation=()",
	"payment=()",
	"usb=()",
].join(", ")

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
	"content-security-policy": CONTENT_SECURITY_POLICY,
	"permissions-policy": PERMISSIONS_POLICY,
	"referrer-policy": "no-referrer",
	"x-content-type-options": "nosniff",
	"x-frame-options": "DENY",
	"cross-origin-opener-policy": "same-origin",
}

/** The same headers as a Cloudflare `_headers` file, for sites served by the asset layer alone. */
export const headersFile = (headers: Readonly<Record<string, string>> = SECURITY_HEADERS): string =>
	["/*", ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`)].join("\n") + "\n"
