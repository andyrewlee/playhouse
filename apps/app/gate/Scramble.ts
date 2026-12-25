/** What only this worker can make from these words, in hex: nobody can read the words back from it. */
export const scramble = async (words: string, secret: string): Promise<string> => {
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	)
	const made = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(words))
	return Array.from(new Uint8Array(made), (byte) => byte.toString(16).padStart(2, "0")).join("")
}
