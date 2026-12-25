import { describe, expect, test } from "bun:test"
import { speakableSounds } from "./sounds"

describe("speakableSounds", () => {
	test("continuants are stretched, stops get a keyword", () => {
		expect(speakableSounds("Say /m/.")).toBe("Say mmm.")
		expect(speakableSounds("H₂O and C₁₂H₂₂O₁₁")).toBe("H2O and C12H22O11")
		expect(speakableSounds("Pig starts with /p/!")).toBe("Pig starts with p, as in pig!")
		expect(speakableSounds("/a/ /t/")).toBe("a, as in apple t, as in tree")
	})
	test("digraphs and long vowels", () => {
		expect(speakableSounds("/sh/")).toBe("shhh")
		expect(speakableSounds("/ch/")).toBe("ch, as in chin")
		expect(speakableSounds("/ā/")).toBe("ā, as in cake")
	})
	test("a word or letters left out are said as blank", () => {
		expect(speakableSounds("The dog ___ across the floor.")).toBe("The dog blank across the floor.")
		expect(speakableSounds("Milk goes ___.")).toBe("Milk goes blank.")
		expect(speakableSounds("___ + 4 = 9")).toBe("blank + 4 = 9")
	})
	test("leaves other text alone", () => {
		expect(speakableSounds("Half and/or whole: 1/2")).toBe("Half and/or whole: 1/2")
		expect(speakableSounds("mmm, like a yummy cake")).toBe("mmm, like a yummy cake")
	})
})

describe("blend and build-word speech", () => {
	test("a run of sound tokens becomes 'the sounds'", async () => {
		const { withoutSoundTokens, soundTokens, soundsParentCard } = await import("./sounds")
		expect(withoutSoundTokens("Listen: /p/ /a/ /t/. Which one?")).toBe(
			"Listen: the sounds. Which one?",
		)
		expect(withoutSoundTokens("Blend /m/-/o/-/p/!")).toBe("Blend the sounds!")
		expect(soundTokens("Blend /sh/ /i/ /p/")).toEqual(["sh", "i", "p"])
		expect(soundsParentCard(["p", "a", "t"])).toBe(
			'You say the sounds: /p/ /a/ /t/. Short and crisp, no "uh".',
		)
	})
})

describe("the sounds a grown-up records", () => {
	test("every letter, short and long vowel, and sh, ch, th, oo, with a keyword and a tip", async () => {
		const { LETTER_SOUNDS } = await import("./sounds")
		const letters = new Set(
			LETTER_SOUNDS.filter((s) => s.group === "short-vowel" || s.group === "consonant").flatMap(
				(s) => s.letters,
			),
		)
		expect([...letters].sort().join("")).toBe("abcdefghijklmnopqrstuvwxyz")
		expect(LETTER_SOUNDS.filter((s) => s.group === "long-vowel").map((s) => s.id)).toEqual([
			"ā",
			"ē",
			"ī",
			"ō",
			"ū",
		])
		expect(LETTER_SOUNDS.filter((s) => s.group === "digraph").map((s) => s.id)).toEqual([
			"sh",
			"ch",
			"th",
			"oo",
		])
		expect(new Set(LETTER_SOUNDS.map((s) => s.id)).size).toBe(LETTER_SOUNDS.length)
		for (const s of LETTER_SOUNDS) {
			expect(s.keyword.length).toBeGreaterThan(1)
			expect(s.tip).not.toContain("—")
		}
	})

	test("other spellings and stretched sounds use the same recording", async () => {
		const { clipIdFor } = await import("./sounds")
		expect(clipIdFor("c")).toBe("k")
		expect(clipIdFor("K")).toBe("k")
		expect(clipIdFor("q")).toBe("kw")
		expect(clipIdFor("x")).toBe("ks")
		expect(clipIdFor("mmm")).toBe("m")
		expect(clipIdFor("aaa")).toBe("a")
		expect(clipIdFor("a_e")).toBe("ā")
		expect(clipIdFor("ee")).toBe("ē")
		expect(clipIdFor("sh")).toBe("sh")
		expect(clipIdFor("at")).toBeUndefined()
		expect(clipIdFor("oo")).toBe("oo")
		expect(clipIdFor("ou")).toBeUndefined()
	})

	test("every single sound the course writes as /x/ has a recording to make", async () => {
		const { clipIdFor, soundTokens } = await import("./sounds")
		const course = await Bun.file(
			new URL("../../../../packages/content/generated/course.json", import.meta.url),
		).text()
		// A web address in a list of sources, such as scielo.br/j/pp/, is not a sound.
		const singles = new Set(
			soundTokens(course.replace(/https?:\/\/[^\s"<>]+/g, ""))
				.map((t) => t.toLowerCase())
				.filter(
					(t) =>
						t.length === 1 ||
						/^(.)\1+$/.test(t) ||
						["sh", "ch", "th", "oo", "kw", "ks"].includes(t),
				),
		)
		expect([...singles].filter((t) => !clipIdFor(t))).toEqual([])
	})

	test("a line splits around the sounds that have a recording", async () => {
		const { splitByClips } = await import("./sounds")
		const has = (id: string) => ["p", "k"].includes(id)
		expect(splitByClips("Pig starts with /p/!", () => false)).toEqual([
			{ text: "Pig starts with /p/!" },
		])
		expect(splitByClips("Pig starts with /p/!", has)).toEqual([
			{ text: "Pig starts with" },
			{ clip: "p" },
		])
		expect(splitByClips("/c/ /a/ /t/", has)).toEqual([{ clip: "k" }, { text: "/a/ /t/" }])
		expect(splitByClips("Say /p/, then /k/.", has)).toEqual([
			{ text: "Say" },
			{ clip: "p" },
			{ text: ", then" },
			{ clip: "k" },
		])
	})

	test("the parent card says when the sounds play from the recordings", async () => {
		const { soundsParentCard } = await import("./sounds")
		expect(soundsParentCard(["p", "a", "t"], [false, false, false])).toBe(
			'You say the sounds: /p/ /a/ /t/. Short and crisp, no "uh".',
		)
		expect(soundsParentCard(["p", "a", "t"], [true, true, true])).toBe(
			"The sounds play from your recordings: /p/ /a/ /t/. Your child can tap a sound to hear it again.",
		)
		expect(soundsParentCard(["p", "a", "t"], [true, false, false])).toContain(
			"The ones you recorded also play when tapped.",
		)
	})
})
