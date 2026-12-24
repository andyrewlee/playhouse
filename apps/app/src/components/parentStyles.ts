/**
 * StyleX styles shared by the grown-up pages (Today, Lessons, Course, Settings and the rest, and the
 * Effect UI pages in islands/). Each is value for value what the named class in styles.css or
 * parent.css, or the Tailwind utilities, gave that element before. One element takes
 * its styles from StyleX alone: no named class with CSS of its own, no Tailwind utility.
 *
 * Dark mode: THEME_SCRIPT puts `dark` on <html>, and a value keyed DARK applies under it, the same
 * selector as Tailwind's `dark:` variant.
 */
import { sx, type SxStyle } from "@playhouse/ui/sx"
import * as stylex from "@stylexjs/stylex"

/** The key for a dark-mode value: `color: { default: "#fff", [DARK]: "var(--background)" }`. */
export const DARK = ":is(.dark *)"

/** Just the class names, for a component that takes a className (Button, Chip, Callout). */
export const cls = (marker: string | undefined, ...styles: ReadonlyArray<SxStyle>): string =>
	sx(marker, ...styles).className

export const ps = stylex.create({
	/** The page column (was .page). */
	page: {
		maxWidth: 960,
		marginInline: "auto",
		paddingTop: { default: 16, "@media (min-width: 720px)": 28 },
		paddingInline: { default: 16, "@media (min-width: 720px)": 32 },
		paddingBottom: 72,
		overflowWrap: "anywhere",
	},
	/** A bordered panel (was .card). */
	card: {
		backgroundColor: "var(--card)",
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: "var(--border)",
		borderRadius: "var(--radius)",
		paddingBlock: 14,
		paddingInline: 16,
	},
	/** Tailwind's text-sm. */
	small: { fontSize: 12, lineHeight: 1.45 },
	/** The old .small: a little smaller, same line height. */
	smaller: { fontSize: 13 },
	/** Tailwind's text-muted-foreground (and the old .muted). */
	muted: { color: "var(--muted-foreground)" },
	block: { display: "block" },
	/** A link in a line of text. */
	link: {
		color: "var(--primary)",
		textDecorationLine: "underline",
		textUnderlineOffset: "0.2em",
		textDecorationThickness: 1,
	},
	m0: { margin: 0 },
	textCenter: { textAlign: "center" },
	/** Tailwind's sr-only: read by screen readers, not shown. */
	srOnly: {
		position: "absolute",
		width: 1,
		height: 1,
		padding: 0,
		margin: -1,
		overflow: "hidden",
		clipPath: "inset(50%)",
		whiteSpace: "nowrap",
		borderWidth: 0,
	},
	/** A heading between parts of a page (was .section-title). */
	/** Under a page's header, and between two paragraphs: the reset leaves no gap of its own. */
	header: { marginBottom: 16 },
	next: { marginTop: "0.75em" },
	sectionTitle: { marginTop: 32, marginBottom: 10, fontSize: 15 },
	/** A smaller heading inside a part (was .sub-title). */
	subTitle: { fontSize: 14, marginTop: 20, marginInline: 0, marginBottom: 8 },
	/** The short line over a title: where you are, in the primary colour (was .eyebrow). */
	eyebrow: {
		fontSize: 12,
		fontWeight: 500,
		color: "var(--muted-foreground)",
		marginTop: 0,
		marginInline: 0,
		marginBottom: 6,
	},
	/** The privacy line at the foot of a page: mt-7 text-center text-sm text-muted-foreground. */
	footnote: {
		marginTop: "1.75rem",
		fontSize: 12,
		lineHeight: 1.45,
		color: "var(--muted-foreground)",
	},
	/** A wrapping row of buttons (was .today-actions, .week-actions, .free-actions). */
	actions: { display: "flex", flexWrap: "wrap", gap: 10 },
	/** The centred row of links at the foot of a page (was .home-links). */
	homeLinks: {
		display: "flex",
		flexWrap: "wrap",
		gap: 10,
		justifyContent: "center",
		marginTop: 22,
	},
	/** A warning line (was .warn). */
	warn: { color: "var(--tone-yellow-ink)" },
	/** A tick box or radio with its words, 44 px high (was label.check). */
	check: { display: "inline-flex", gap: 8, alignItems: "center", minHeight: 44 },
	/** A card of settings fields (was .form). */
	form: { display: "grid", gap: 14, marginBottom: 14 },
	/** A card that leads to another page: words, then a button (was .card.check-cta). */
	cta: {
		display: "flex",
		flexWrap: "wrap",
		gap: 10,
		alignItems: "center",
		justifyContent: "space-between",
		marginBlock: 14,
		backgroundColor: "var(--primary-wash)",
		borderColor: {
			default: "color-mix(in oklab, var(--primary) 18%, var(--border))",
			[DARK]: "var(--border)",
		},
		boxShadow: "none",
	},
	/** The words in a .check-cta card. */
	ctaText: { margin: 0, flexGrow: 1, flexShrink: 1, flexBasis: 220 },
	/** Level and area switches: a wrapping row of pill buttons (was .week-tabs). */
	tabs: { display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 },
	/** One pill button (was .week-tab). */
	tab: {
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: "var(--border)",
		backgroundColor: {
			default: "var(--card)",
			":hover": { default: null, "@media (hover: hover)": "var(--muted)" },
		},
		color: "var(--foreground)",
		borderRadius: 999,
		paddingBlock: 8,
		paddingInline: 16,
		cursor: "pointer",
		fontWeight: 600,
		minHeight: 44,
	},
	/** The chosen pill (was .week-tab.on). */
	tabOn: {
		backgroundColor: { default: "var(--primary)", ":hover": "var(--primary)" },
		color: "var(--primary-foreground)",
		borderColor: "var(--primary)",
	},
	/** A part of the standards and skill map pages (was .std-section). */
	stdSection: { marginBottom: 18 },
	/** A folding card for one domain or unit (was .card.std-domain). */
	stdDomain: { marginBottom: 10, paddingBlock: 12, paddingInline: 16 },
	stdSummary: {
		cursor: "pointer",
		fontWeight: 600,
		minHeight: 44,
		display: "flex",
		flexWrap: "wrap",
		alignItems: "center",
		rowGap: 4,
		columnGap: 10,
	},
	/** The title in a summary: takes the free space (was .te-title). */
	grow: { flexGrow: 1, flexShrink: 1, flexBasis: "auto" },
	stdRows: {
		listStyle: "none",
		padding: 0,
		marginTop: 8,
		marginInline: 0,
		marginBottom: 0,
		display: "grid",
		gap: 8,
	},
	stdRow: {
		borderTopWidth: 1,
		borderTopStyle: "solid",
		borderTopColor: "var(--border)",
		paddingTop: 8,
	},
	stdRowHead: { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" },
	stdText: { marginBlock: 4, marginInline: 0 },
	/** A line with a chip and words (was .extra-note). */
	extraNote: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 },
	/** A stack of cards: units or lessons (was .unit-list, .lesson-list). */
	stack: { display: "grid", gap: 10, listStyle: "none", padding: 0, margin: 0 },
	/** A lesson row: title and notes, then status at the far end (was .lesson-link). */
	lessonRow: {
		display: "flex",
		flexWrap: "wrap",
		justifyContent: "space-between",
		gap: 8,
		alignItems: "center",
	},
	/** A link a thumb aims at: 44 px tall without changing how the line looks. */
	tapLink: { display: "inline-block", paddingBlock: 10 },
	/** Standard code chips under a lesson (was .codes). */
	codes: { display: "flex", flexWrap: "wrap", gap: 4, marginBlock: 6, marginInline: 0 },
	/** The three level cards (was .level-grid). */
	levelGrid: {
		display: "grid",
		gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
		gap: 14,
	},
	/** A level card as a button (was button.card.level-card). */
	levelCard: {
		textAlign: "left",
		cursor: "pointer",
		width: "100%",
		display: "flex",
		flexDirection: "column",
		gap: 6,

		color: "var(--foreground)",
		backgroundColor: {
			default: "var(--card)",
			":hover": { default: null, "@media (hover: hover)": "var(--muted)" },
		},
	},
	levelBadge: {
		fontSize: 17,
		fontWeight: 600,
		lineHeight: 1.1,
	},
	levelAges: { fontWeight: 600, color: "var(--muted-foreground)" },
	/** A unit card (was .card.unit-card.unit-link): a round number, then the title. */
	unitCard: {
		display: "flex",
		gap: 14,
		alignItems: "center",
		textDecorationLine: "none",
		color: "var(--foreground)",
		transitionProperty: "border-color, box-shadow",
		transitionDuration: "150ms",
		borderColor: {
			default: "var(--border)",
			":hover": {
				default: null,
				"@media (hover: hover)": "color-mix(in oklab, var(--primary) 35%, var(--border))",
			},
		},
		borderRadius: { default: "var(--radius)", ":focus-visible": 10 },
		outline: { default: null, ":focus-visible": "2px solid var(--ring)" },
		outlineOffset: { default: null, ":focus-visible": 2 },
	},
	/** A unit card as a button (was button.card.unit-card). */
	unitButton: {
		textAlign: "left",
		cursor: "pointer",
		width: "100%",
		display: "flex",
		gap: 14,
		alignItems: "center",
	},
	/** The unit's number in a yellow circle (was .unit-num); dark text on yellow at night too. */
	unitNum: {
		flexGrow: 0,
		flexShrink: 0,
		flexBasis: 36,
		height: 36,
		borderRadius: 8,
		backgroundColor: "var(--accent)",
		display: "grid",
		placeItems: "center",
		fontWeight: 600,
		fontSize: 14,
		color: "var(--accent-foreground)",
	},
	/** Mastery badges with their counts, in a wrapping row (was .glance-counts). */
	counts: {
		listStyle: "none",
		padding: 0,
		marginTop: 6,
		marginInline: 0,
		marginBottom: 12,
		display: "flex",
		flexWrap: "wrap",
		rowGap: 8,
		columnGap: 16,
	},
	/** The age buttons on Today's welcome and Setup (was .age-buttons). */
	ages: { display: "flex", flexWrap: "wrap", gap: 10, marginBlock: 12, marginInline: 0 },
	age: { flexGrow: 1, flexShrink: 1, flexBasis: 90, minWidth: "max-content" },
	/** Tailwind's my-3, for a Callout between paragraphs. */
	my3: { marginBlock: "0.75rem" },
	/** A list with no bullets or indent. */
	plainList: { listStyle: "none", padding: 0 },
})

/** A mastery badge: "Secure", "On the way" and the rest (was .mastery and its tones). */
export const mastery = stylex.create({
	base: {
		display: "inline-block",
		borderRadius: 999,
		paddingBlock: 2,
		paddingInline: 10,
		fontSize: 12,
		fontWeight: 500,
		backgroundColor: "var(--secondary)",
	},
	emerging: { backgroundColor: "var(--tone-blue-bg)", color: "var(--tone-blue-ink)" },
	developing: { backgroundColor: "var(--tone-yellow-bg)", color: "var(--tone-yellow-ink)" },
	secure: { backgroundColor: "var(--tone-green-bg)", color: "var(--tone-green-ink)" },
	slipping: { backgroundColor: "var(--tone-red-bg)", color: "var(--tone-red-ink)" },
})

/** The tone of a mastery badge, or none for the plain one. */
export type MasteryTone = "emerging" | "developing" | "secure" | "slipping" | null

/** Props for a mastery badge of that tone. */
export const masteryBadge = (tone: MasteryTone) =>
	sx(undefined, mastery.base, tone !== null && mastery[tone])

/** Breadcrumbs (was .crumbs): links get a 44 px tall target without changing how the line looks. */
export const crumbs = stylex.create({
	nav: { marginBottom: 8, fontSize: 13, color: "var(--muted-foreground)" },
	link: {
		textDecorationLine: "none",
		display: "inline-block",
		paddingBlock: 10,
		borderRadius: { default: null, ":focus-visible": 10 },
		outline: { default: null, ":focus-visible": "2px solid var(--ring)" },
		outlineOffset: { default: null, ":focus-visible": 2 },
	},
	current: { color: "var(--foreground)", fontWeight: 500 },
})

/** A row of answer buttons, as on the placement check and Check (was .status-buttons, .status-btn). */
export const statusBtn = stylex.create({
	row: {
		display: "flex",
		flexWrap: "wrap",
		gap: 8,
		marginTop: 10,
		marginInline: 0,
		marginBottom: 6,
	},
	btn: {
		flexGrow: 1,
		flexShrink: 1,
		flexBasis: 100,
		minHeight: 48,
		borderRadius: 999,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: "var(--border)",
		backgroundColor: "var(--card)",
		color: "var(--foreground)",
		fontWeight: 600,
		cursor: "pointer",
		paddingBlock: 8,
		paddingInline: 12,
	},
})
