/**
 * Picture keys that @playhouse/art does not draw fall back to a big emoji, and the word is spoken.
 * Covers every picture key in the authored K1, K2 and K3 content plus common nouns.
 * Unknown keys show the word in big text instead.
 */
import { myWordFor } from "./pictures"

export const EMOJI: Record<string, string> = {
	// animals
	ant: "🐜",
	bat: "🦇",
	bear: "🐻",
	bee: "🐝",
	bird: "🐦",
	bug: "🐛",
	butterfly: "🦋",
	cat: "🐱",
	chick: "🐤",
	chicken: "🐔",
	cow: "🐮",
	crab: "🦀",
	cub: "🐻",
	dinosaur: "🦕",
	dog: "🐶",
	duck: "🦆",
	elephant: "🐘",
	fish: "🐟",
	fox: "🦊",
	frog: "🐸",
	giraffe: "🦒",
	goat: "🐐",
	hen: "🐔",
	horse: "🐴",
	kangaroo: "🦘",
	ladybug: "🐞",
	lion: "🦁",
	monkey: "🐵",
	moth: "🦋",
	mouse: "🐭",
	mule: "🫏",
	octopus: "🐙",
	owl: "🦉",
	penguin: "🐧",
	pig: "🐷",
	pup: "🐶",
	puppy: "🐶",
	rabbit: "🐰",
	bunny: "🐰",
	rat: "🐀",
	shark: "🦈",
	sheep: "🐑",
	snail: "🐌",
	snake: "🐍",
	tiger: "🐯",
	turtle: "🐢",
	whale: "🐳",
	worm: "🪱",
	zebra: "🦓",
	kitten: "🐱",
	lamb: "🐑",
	seal: "🦭",
	deer: "🦌",
	squirrel: "🐿️",
	spider: "🕷️",
	dolphin: "🐬",
	panda: "🐼",
	koala: "🐨",
	bee_hive: "🐝",
	hive: "🐝",
	nest: "🪺",
	egg: "🥚",
	feather: "🪶",
	bone: "🦴",
	fin: "🦈",
	// food
	apple: "🍎",
	banana: "🍌",
	bread: "🍞",
	cake: "🍰",
	carrot: "🥕",
	cheese: "🧀",
	cherry: "🍒",
	cookie: "🍪",
	corn: "🌽",
	"egg-fried": "🍳",
	grapes: "🍇",
	lemon: "🍋",
	milk: "🥛",
	nut: "🥜",
	orange: "🍊",
	pear: "🍐",
	pizza: "🍕",
	pumpkin: "🎃",
	strawberry: "🍓",
	tomato: "🍅",
	watermelon: "🍉",
	pie: "🥧",
	soup: "🍲",
	sandwich: "🥪",
	rice: "🍚",
	peach: "🍑",
	pineapple: "🍍",
	potato: "🥔",
	juice: "🧃",
	icecream: "🍦",
	"ice-cream": "🍦",
	honey: "🍯",
	jam: "🍯",
	jar: "🫙",
	muffin: "🧁",
	cupcake: "🧁",
	popcorn: "🍿",
	// home and things
	bag: "👜",
	ball: "⚽",
	balloon: "🎈",
	basket: "🧺",
	bath: "🛁",
	tub: "🛁",
	bed: "🛏️",
	cot: "🛏️",
	bell: "🔔",
	"bell-ring": "🔔",
	bench: "🪑",
	chair: "🪑",
	block: "🧱",
	book: "📖",
	bowl: "🥣",
	dish: "🍽️",
	box: "📦",
	brush: "🪥",
	toothbrush: "🪥",
	bucket: "🪣",
	calendar: "📅",
	can: "🥫",
	candle: "🕯️",
	clock: "🕰️",
	watch: "⌚",
	coin: "🪙",
	crayon: "🖍️",
	pencil: "✏️",
	pen: "🖊️",
	paint: "🎨",
	cup: "🥤",
	"cup-tea": "🍵",
	mug: "☕",
	jug: "🫗",
	dice: "🎲",
	doll: "🪆",
	teddy: "🧸",
	door: "🚪",
	gate: "🚧",
	drum: "🥁",
	guitar: "🎸",
	music: "🎵",
	fan: "🪭",
	fork: "🍴",
	spoon: "🥄",
	pan: "🍳",
	pot: "🍲",
	lid: "🫕",
	gift: "🎁",
	globe: "🌍",
	map: "🗺️",
	hammer: "🔨",
	key: "🔑",
	lock: "🔒",
	ladder: "🪜",
	kite: "🪁",
	magnet: "🧲",
	mop: "🧹",
	broom: "🧹",
	phone: "📱",
	rake: "🍂",
	ring: "💍",
	rope: "🪢",
	yarn: "🧶",
	rug: "🟫",
	scissors: "✂️",
	shovel: "🪏",
	tape: "📏",
	top: "🪀",
	"yo-yo": "🪀",
	yoyo: "🪀",
	umbrella: "☂️",
	"umbrella-rain": "☔",
	net: "🥅",
	pin: "📌",
	web: "🕸️",
	lamp: "💡",
	sled: "🛷",
	toy: "🧸",
	puzzle: "🧩",
	star: "⭐",
	heart: "❤️",
	rocket: "🚀",
	tent: "⛺",
	flag: "🚩",
	glasses: "👓",
	// clothes
	cap: "🧢",
	hat: "👒",
	"hat-winter": "🧢",
	cape: "🦸",
	crown: "👑",
	dress: "👗",
	glove: "🧤",
	jacket: "🧥",
	scarf: "🧣",
	shirt: "👕",
	shoe: "👟",
	sock: "🧦",
	wig: "💇",
	bib: "👶",
	boot: "🥾",
	mitten: "🧤",
	// body
	chin: "🙂",
	ear: "👂",
	eye: "👁️",
	hand: "✋",
	lips: "👄",
	nose: "👃",
	teeth: "🦷",
	tooth: "🦷",
	thumb: "👍",
	foot: "🦶",
	leg: "🦵",
	arm: "💪",
	head: "🙂",
	hair: "💇",
	// people
	baby: "👶",
	boy: "👦",
	girl: "👧",
	kid: "🧒",
	dad: "👨",
	mom: "👩",
	mum: "👩",
	grandma: "👵",
	grandpa: "👴",
	teacher: "🧑‍🏫",
	doctor: "🧑‍⚕️",
	vet: "🧑‍⚕️",
	police: "👮",
	firefighter: "🧑‍🚒",
	family: "👪",
	friend: "🧒",
	// places and nature
	beach: "🏖️",
	cactus: "🌵",
	cloud: "☁️",
	farm: "🚜",
	fire: "🔥",
	flower: "🌸",
	tulip: "🌷",
	sunflower: "🌻",
	hill: "⛰️",
	mountain: "🏔️",
	home: "🏠",
	house: "🏠",
	hut: "🛖",
	igloo: "🧊",
	ice: "🧊",
	lake: "🏞️",
	leaf: "🍃",
	log: "🪵",
	moon: "🌙",
	night: "🌙",
	park: "🏞️",
	pine: "🌲",
	tree: "🌳",
	plant: "🪴",
	seed: "🌱",
	rain: "🌧️",
	rainbow: "🌈",
	rock: "🪨",
	school: "🏫",
	snowflake: "❄️",
	snowman: "⛄",
	cold: "🥶",
	hot: "🥵",
	sun: "☀️",
	volcano: "🌋",
	water: "💧",
	wind: "🌬️",
	sand: "🏖️",
	shell: "🐚",
	mud: "🟤",
	grass: "🌿",
	// vehicles
	airplane: "✈️",
	plane: "✈️",
	bike: "🚲",
	boat: "⛵",
	bus: "🚌",
	car: "🚗",
	firetruck: "🚒",
	jet: "✈️",
	ship: "🚢",
	train: "🚂",
	truck: "🚚",
	van: "🚐",
	tractor: "🚜",
	helicopter: "🚁",
	// actions and feelings (used as picture keys by some lessons)
	angry: "😠",
	happy: "😊",
	sad: "😢",
	scared: "😨",
	calm: "😌",
	surprised: "😮",
	sleepy: "😴",
	"hot-face": "🥵",
	laugh: "😂",
	clap: "👏",
	climb: "🧗",
	dance: "💃",
	dig: "⛏️",
	eat: "🍽️",
	hop: "🐇",
	hug: "🤗",
	jump: "🤸",
	kick: "🦵",
	nap: "😴",
	sleep: "😴",
	pop: "🎈",
	read: "📖",
	run: "🏃",
	sit: "🪑",
	slide: "🛝",
	swim: "🏊",
	tag: "🏃",
	walk: "🚶",
	write: "✍️",
	make: "🛠️",
	up: "⬆️",
	down: "⬇️",
	// sports
	baseball: "⚾",
	"baseball-bat": "🏏",
	bat_ball: "🏏",
	// more from the course content
	alligator: "🐊",
	ambulance: "🚑",
	bicycle: "🚲",
	bun: "🍞",
	cheetah: "🐆",
	cook: "🧑‍🍳",
	counter: "🔴",
	cry: "😢",
	dime: "🪙",
	elf: "🧝",
	game: "🎲",
	garage: "🏠",
	"go-light": "🚦",
	ham: "🍖",
	kit: "🧰",
	man: "👨",
	woman: "👩",
	math: "🔢",
	"no-sign": "🚫",
	path: "🛤️",
	pet: "🐶",
	plate: "🍽️",
	ram: "🐏",
	ride: "🎠",
	robe: "🥋",
	robot: "🤖",
	six: "6️⃣",
	snowball: "⚪",
	sprout: "🌱",
	"thumbs-up": "👍",
	"thumbs-down": "👎",
	troll: "👹",
	tube: "🧪",
	unicorn: "🦄",
	wave: "👋",
	window: "🪟",
	words: "🔤",
	road: "🛣️",
	tracks: "🐾",
	scale: "⚖️",
	cupcakes: "🧁",
	"line-across": "➖",
	"line-horizontal": "➖",
	"line-down": "│",
	page: "📄",
	letter: "🔤",
	// shapes and numbers
	circle: "⚪",
	square: "🟦",
	triangle: "🔺",
	cone: "🍦",
	cube: "🧊",
	numbers: "🔢",
	ten: "🔟",
	red: "🟥",
	yellow: "🟨",
	green: "🟩",
	blue: "🟦",
	purple: "🟪",
	brown: "🟫",
}

const COLOR_SQUARES: Record<string, string> = {
	red: "🟥",
	yellow: "🟨",
	green: "🟩",
	blue: "🟦",
	orange: "🟧",
	purple: "🟪",
	brown: "🟫",
	black: "⬛",
	white: "⬜",
}
const NUMBER_WORD: Record<string, number> = {
	one: 1,
	two: 2,
	three: 3,
	four: 4,
	five: 5,
	six: 6,
	seven: 7,
	eight: 8,
	nine: 9,
	ten: 10,
}
const PREPOSITIONS = new Set([
	"in",
	"on",
	"under",
	"behind",
	"over",
	"front",
	"next",
	"beside",
	"and",
])

/** The emoji for one key, exactly or with simple plural endings removed. */
export function emojiFor(key: string): string | undefined {
	const k = key
		.trim()
		.toLowerCase()
		.replace(/[_\s]+/g, "-")
	if (EMOJI[k]) return EMOJI[k]
	if (k.endsWith("s") && EMOJI[k.slice(0, -1)]) return EMOJI[k.slice(0, -1)]
	if (k.endsWith("es") && EMOJI[k.slice(0, -2)]) return EMOJI[k.slice(0, -2)]
	if (k.endsWith("ies") && EMOJI[`${k.slice(0, -3)}y`]) return EMOJI[`${k.slice(0, -3)}y`]
	return EMOJI[k.replace(/-/g, "")]
}

export interface Fallback {
	/** Emoji to show, repeated count times. */
	emoji: string
	count: number
	/** A second emoji shown after a small word, for keys like "bear-under-box". */
	second?: { word: string; emoji: string }
	/** A numeral shown after the picture, for keys like "car-on-3". */
	numeral?: number
	scale?: number | undefined
	flip?: boolean
}

/**
 * Turn a picture key that @playhouse/art doesn't draw into emoji: "plate-3-apples" is 3 apples,
 * "bear-under-box" is a bear, "under" and a box, "big-elephant" is a large elephant,
 * "pattern-yellow-green" is a row of colour squares. Returns null for keys with no emoji at all.
 */
export function fallbackFor(key: string): Fallback | null {
	const k = key.trim().toLowerCase()
	const direct = emojiFor(k)
	if (direct) return { emoji: direct, count: 1 }
	const t = k.split(/[-_\s]+/).filter(Boolean)
	if (t[0] === "pattern") {
		const sq = t
			.slice(1)
			.map((c) => COLOR_SQUARES[c] ?? emojiFor(c) ?? "")
			.filter(Boolean)
		return sq.length ? { emoji: [...sq, ...sq].join(""), count: 1 } : null
	}
	const flip = k.includes("upside-down")
	const scale = t.includes("big")
		? 1.25
		: t.includes("small") || t.includes("little")
			? 0.6
			: undefined
	const numIdx = t.findIndex((w) => /^\d+$/.test(w) || NUMBER_WORD[w] !== undefined)
	if (numIdx >= 0) {
		const n = /^\d+$/.test(t[numIdx]!) ? Number(t[numIdx]) : NUMBER_WORD[t[numIdx]!]!
		const after = t.slice(numIdx + 1).join("-")
		const before = t.slice(0, numIdx).filter((w) => !PREPOSITIONS.has(w))
		if (t[numIdx - 1] === "on" && before.length) {
			const e = emojiFor(before.join("-")) ?? emojiFor(before[0]!)
			if (e) return { emoji: e, count: 1, numeral: n }
		}
		const noun = after
			? emojiFor(after)
			: (emojiFor(before.join("-")) ?? emojiFor(before.at(-1) ?? ""))
		if (noun) return { emoji: noun, count: Math.min(Math.max(n, 1), 20) }
	}
	// "a-and-b", "a-under-b", "bunny-in-front-carrot"
	const prep = t.findIndex((w, i) => i > 0 && PREPOSITIONS.has(w))
	if (prep > 0) {
		const a = emojiFor(t.slice(0, prep).join("-")) ?? emojiFor(t[prep - 1]!)
		let j = prep
		while (j < t.length && PREPOSITIONS.has(t[j]!)) j++
		const b = emojiFor(t.slice(j).join("-")) ?? emojiFor(t[j] ?? "")
		if (a && b)
			return {
				emoji: a,
				count: 1,
				second: { word: t.slice(prep, j).join(" "), emoji: b },
				scale,
				flip,
			}
		if (a) return { emoji: a, count: 1, scale, flip }
	}
	for (const w of t) {
		const e = emojiFor(w)
		if (e) return { emoji: e, count: 1, scale, flip }
	}
	return null
}

/** The spoken word for a picture key: "cup-tea" -> "cup of tea"-ish plain words. */
export function wordFor(key: string): string {
	const special: Record<string, string> = {
		"cup-tea": "tea",
		"egg-fried": "fried egg",
		"hat-winter": "winter hat",
		"umbrella-rain": "umbrella",
		"bell-ring": "bell",
		"hot-face": "hot",
		"baseball-bat": "bat",
		"yo-yo": "yo-yo",
		"dog-under-chair": "dog under the chair",
		teddy: "teddy bear",
		firetruck: "fire truck",
	}
	return special[key] ?? myWordFor(key) ?? key.replace(/[-_]+/g, " ")
}
