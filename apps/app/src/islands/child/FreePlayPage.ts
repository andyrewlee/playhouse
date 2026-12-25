/**
 * Free play, in Effect UI (`/free`): the grown-up makes a lesson of their own. Pick a kind of
 * lesson, type the letters, words or numbers the child is working on, and play it; the same page
 * starts "Thinking like a computer" and shows the lesson's code for adding it to the curriculum.
 *
 * Elm style: the Model is the kind and the form (engine/freeplay.ts `FreeForm`); the lesson is
 * built from them as the view draws (`buildSpec`). Play writes it to the shared CustomLesson atom
 * and asks for `/free-play`, where the lesson player plays it.
 */
import * as stylex from "@stylexjs/stylex"
import { PICTURE_NAMES } from "@playhouse/art"
import {
	ColorSchema,
	MoodSchema,
	PatternKindSchema,
	ShapeSchema,
	type LessonKind,
} from "@playhouse/curriculum"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Button } from "@playhouse/uicontext/Button"
import { Checkbox } from "@playhouse/uicontext/Checkbox"
import { FormField, Input, Select } from "@playhouse/uicontext/FormControls"
import { ToggleGroup } from "@playhouse/uicontext/ToggleGroup"
import { ps } from "../../components/parentStyles"
import { COMPUTING_PRACTICE } from "../../engine/computing"
import {
	ALL_COLORS,
	ALL_MOODS,
	ALL_PATTERNS,
	ALL_SHAPES,
	buildSpec,
	DEFAULT_FORM,
	fieldsFor,
	type FreeForm,
} from "../../engine/freeplay"
import { ALL_KINDS, KIND_META, lessonTitle } from "../../engine/meta"
import { CustomLesson } from "../atoms"
import { Crumbs } from "../shared/Crumbs"
import { sx } from "../sx"

const Kind = Schema.Literals(ALL_KINDS as [LessonKind, ...LessonKind[]])

export const FreeFormSchema = Schema.Struct({
	letters: Schema.String,
	kase: Schema.Literals(["upper", "lower", "both"]),
	words: Schema.String,
	max: Schema.Finite,
	within: Schema.Finite,
	colors: Schema.Array(ColorSchema),
	shapes: Schema.Array(ShapeSchema),
	moods: Schema.Array(MoodSchema),
	pattern: PatternKindSchema,
	pictures: Schema.String,
	pairs: Schema.String,
	numbers: Schema.String,
})

export const FreePlayPageModel = Schema.Struct({ kind: Kind, form: FreeFormSchema })
type FreePlayPageModel = typeof FreePlayPageModel.Type

/** The form's typed fields. */
const TextField = Schema.Literals(["letters", "words", "numbers", "pictures", "pairs"])
type TextField = typeof TextField.Type
/** The form's ticked lists. */
const ListField = Schema.Literals(["colors", "shapes", "moods"])
type ListField = typeof ListField.Type

export const FreePlayPageMessage = UiSchema.TaggedEnum({
	ClickedKind: { kind: Kind },
	ChangedText: { field: TextField, value: Schema.String },
	ChangedNumber: { field: Schema.Literals(["max", "within"]), value: Schema.Finite },
	ChangedCase: { kase: Schema.Literals(["upper", "lower", "both"]) },
	ChangedPattern: { pattern: PatternKindSchema },
	ToggledItem: { field: ListField, value: Schema.String, checked: Schema.Boolean },
	ClickedPlay: {},
	ClickedComputing: {},
	ClickedBack: {},
})

type FreePlayPageMessage = typeof FreePlayPageMessage.Type
type H = Html.H<FreePlayPageMessage>

/** Events for the host: open another page of the app. */
export const FreePlayPageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

const s = stylex.create({
	title: { marginTop: 0, marginInline: 0, marginBottom: "0.4em", lineHeight: 1.15 },
	kinds: { marginBlock: 14, display: "flex" },
	fieldset: {
		borderWidth: 2,
		borderStyle: "solid",
		borderColor: "var(--border)",
		borderRadius: 14,
		paddingBlock: 10,
		paddingInline: 12,
	},
	ticks: { display: "flex", flexWrap: "wrap", columnGap: 14, rowGap: 6 },
	actions: { display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 14 },
	spec: {
		whiteSpace: "pre-wrap",
		fontSize: "0.85rem",
		backgroundColor: "var(--secondary)",
		padding: 10,
		borderRadius: 10,
	},
	summary: {
		cursor: "pointer",
		fontWeight: 700,
		minHeight: 44,
		display: "flex",
		alignItems: "center",
	},
})

/** Ticks a value on or off in a list, keeping the list's order. */
function toggle<T>(list: ReadonlyArray<T>, x: T, on: boolean): T[] {
	const without = list.filter((y) => y !== x)
	return on ? [...without, x] : without
}

export const FreePlayPage = Html.component({
	name: "FreePlayPage",
	props: Schema.Struct({}),
	model: FreePlayPageModel,
	message: FreePlayPageMessage,
	events: FreePlayPageEvents,
}).make({
	init: () => ({ kind: "find-letter" as const, form: DEFAULT_FORM }),
	update: {
		ClickedKind: ($, { kind }) => $.evolve({ kind }),
		ChangedText: ($, { field, value }) => $.evolve({ form: (f) => ({ ...f, [field]: value }) }),
		ChangedNumber: ($, { field, value }) => $.evolve({ form: (f) => ({ ...f, [field]: value }) }),
		ChangedCase: ($, { kase }) => $.evolve({ form: (f) => ({ ...f, kase }) }),
		ChangedPattern: ($, { pattern }) => $.evolve({ form: (f) => ({ ...f, pattern }) }),
		ToggledItem: ($, { field, value, checked }) =>
			$.evolve({
				form: (f) => ({ ...f, [field]: toggle(f[field] as ReadonlyArray<string>, value, checked) }),
			}),
		ClickedPlay: ($) =>
			$.run(CustomLesson.set(buildSpec($.model.kind, formOf($.model)))).emit(
				FreePlayPageEvents.RequestedPage({ path: "free-play" }),
			),
		ClickedComputing: ($) => $.emit(FreePlayPageEvents.RequestedPage({ path: "computer-play" })),
		ClickedBack: ($) => $.emit(FreePlayPageEvents.RequestedPage({ path: "" })),
	},
	view: (h, model) => {
		const fields = fieldsFor(model.kind)
		const spec = buildSpec(model.kind, formOf(model))
		return sx(h.div, undefined, ps.page).children(
			Crumbs(h, [["All lessons", "#/library"], ["Free play"]]),
			sx(h.h1, undefined, s.title).children("Make your own lesson"),
			sx(h.p, undefined, ps.muted).children(
				"Pick a kind of lesson, then type the letters, words or numbers your child is working on.",
			),
			ComputingCard(h),
			ToggleGroup(h, {
				label: "Kind of lesson",
				items: ALL_KINDS.map((k) => ({
					value: k,
					label: `${KIND_META[k].icon} ${KIND_META[k].name}`,
				})),
				value: [model.kind],
				// pressing the kind that is already on keeps it on
				onChange: (value) =>
					FreePlayPageMessage.ClickedKind({
						kind: (value[0] as LessonKind | undefined) ?? model.kind,
					}),
				style: s.kinds,
			}),
			sx(h.div, undefined, ps.card, ps.form).children(FormFields(h, model, fields)),
			sx(h.div, undefined, s.actions).children(
				Button(h, { tone: "primary", size: "lg" })
					.on("click", FreePlayPageMessage.ClickedPlay())
					.children(`Play “${lessonTitle(spec)}”`),
				Button(h, { tone: "primary", emphasis: "soft" })
					.on("click", FreePlayPageMessage.ClickedBack())
					.children("Back"),
			),
			sx(h.details, undefined, ps.card).children(
				sx(h.summary, undefined, s.summary).children("Lesson code (to add it to the curriculum)"),
				sx(h.pre, undefined, s.spec).children(JSON.stringify(spec, null, 2)),
			),
		)
	},
})

/** The form as engine/freeplay.ts takes it. */
const formOf = (model: FreePlayPageModel): FreeForm => ({
	...model.form,
	colors: [...model.form.colors],
	shapes: [...model.form.shapes],
	moods: [...model.form.moods],
})

/** "Thinking like a computer": what it is, and Start. */
const ComputingCard = (h: H) =>
	sx(h.section, undefined, ps.card, ps.cta)
		.attr("aria-labelledby", "cs-title")
		.children(
			sx(h.p, undefined, ps.ctaText).children(
				h.b
					.id("cs-title")
					.children(
						h.span.attr("aria-hidden", "true").children(COMPUTING_PRACTICE.icon),
						` ${COMPUTING_PRACTICE.name}`,
					),
				sx(h.span, undefined, ps.block, ps.small, ps.muted).children(
					`Plan a path with arrows, find the step that's wrong, teach a robot with examples, and guess the next word. New each time, at your child's level (${COMPUTING_PRACTICE.standards.join(", ")}).`,
				),
				sx(h.span, undefined, ps.block, ps.small, ps.muted).children(
					`Tip: ${COMPUTING_PRACTICE.tip}`,
				),
			),
			Button(h, { tone: "primary" })
				.on("click", FreePlayPageMessage.ClickedComputing())
				.children("Start"),
		)

const text = (h: H, field: TextField, label: string, value: string, extra: object = {}) =>
	FormField(h, { id: `free-${field}`, label }, (attrs) =>
		Input(h)
			.attrs({ ...attrs, ...extra })
			.value(value)
			.on("input", ({ value }) => FreePlayPageMessage.ChangedText({ field, value })),
	).key(field)

const ticks = (
	h: H,
	field: ListField,
	legend: string,
	all: ReadonlyArray<string>,
	on: ReadonlyArray<string>,
) =>
	sx(h.fieldset, undefined, s.fieldset)
		.key(field)
		.children(
			h.legend.children(legend),
			sx(h.div, undefined, s.ticks).children(
				all.map((value) =>
					Checkbox(h, {
						key: `${field}-${value}`,
						label: value,
						checked: on.includes(value),
						onToggle: (checked) => FreePlayPageMessage.ToggledItem({ field, value, checked }),
					}),
				),
			),
		)

/** The fields this kind of lesson takes, in the form's order. */
function FormFields(h: H, model: FreePlayPageModel, fields: ReadonlyArray<keyof FreeForm>) {
	const f = model.form
	const has = (k: keyof FreeForm) => fields.includes(k)
	return [
		has("letters") && text(h, "letters", "Letters", f.letters, { placeholder: "a, b, c" }),
		has("kase") &&
			FormField(h, { id: "free-kase", label: "Letter case" }, (attrs) =>
				Select(h)
					.attrs(attrs)
					.value(f.kase)
					.on("change", ({ value }) =>
						FreePlayPageMessage.ChangedCase({ kase: value as FreeForm["kase"] }),
					)
					.children(
						h.option.attr("value", "upper").children("Capital (A)"),
						h.option.attr("value", "lower").children("Lowercase (a)"),
						model.kind === "letter-intro" && h.option.attr("value", "both").children("Both (Aa)"),
					),
			).key("kase"),
		has("words") && text(h, "words", "Words", f.words, { placeholder: "cat, sun, pig" }),
		has("max") &&
			FormField(h, { id: "free-max", label: "Up to" }, (attrs) =>
				Input(h)
					.attrs({ ...attrs, type: "number", min: "1", max: "100" })
					.value(String(f.max))
					.on("input", ({ value }) =>
						FreePlayPageMessage.ChangedNumber({ field: "max", value: Number(value) || 0 }),
					),
			).key("max"),
		has("within") &&
			FormField(h, { id: "free-within", label: "Numbers within" }, (attrs) =>
				Input(h)
					.attrs({ ...attrs, type: "number", min: "2", max: "20" })
					.value(String(f.within))
					.on("input", ({ value }) =>
						FreePlayPageMessage.ChangedNumber({ field: "within", value: Number(value) || 0 }),
					),
			).key("within"),
		has("numbers") && text(h, "numbers", "Teen numbers", f.numbers),
		has("pictures") &&
			FormField(
				h,
				{
					id: "free-pictures",
					label: "Pictures",
					description: `Available: ${PICTURE_NAMES.join(", ")}`,
				},
				(attrs) =>
					Input(h)
						.attrs({ ...attrs, list: "pic-names" })
						.value(f.pictures)
						.on("input", ({ value }) =>
							FreePlayPageMessage.ChangedText({ field: "pictures", value }),
						),
			).key("pictures"),
		has("pictures") &&
			h.datalist
				.key("pic-names")
				.id("pic-names")
				.children(PICTURE_NAMES.map((p) => h.option.key(p).attr("value", p))),
		has("pairs") &&
			text(h, "pairs", "Rhyming pairs", f.pairs, { placeholder: "cat-hat, dog-frog" }),
		has("pattern") &&
			FormField(h, { id: "free-pattern", label: "Pattern" }, (attrs) =>
				Select(h)
					.attrs(attrs)
					.value(f.pattern)
					.on("change", ({ value }) =>
						FreePlayPageMessage.ChangedPattern({ pattern: value as FreeForm["pattern"] }),
					)
					.children(ALL_PATTERNS.map((p) => h.option.key(p).attr("value", p).children(p))),
			).key("pattern"),
		has("colors") && ticks(h, "colors", "Colors", ALL_COLORS, f.colors),
		has("shapes") && ticks(h, "shapes", "Shapes", ALL_SHAPES, f.shapes),
		has("moods") && ticks(h, "moods", "Feelings", ALL_MOODS, f.moods),
		fields.length === 0 && sx(h.p, undefined, ps.muted).children("This lesson needs no setup."),
	]
}
