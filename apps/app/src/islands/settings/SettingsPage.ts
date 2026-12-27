/**
 * Settings in Effect UI: the level and the letter sounds (links to their own pages), and
 * the grown-up's choices: the child's name, pace, voice,
 * sounds, motion, the grown-up's cards, the weekly goal, the look back after a lesson, letter
 * colours, the voice line, dark pages and the break reminder.
 *
 * Elm style: the settings live in the app's settings atom, read through UiAtom (../atoms.ts), and
 * every change writes it back, so the other pages see it at once and account/Sync.ts keeps it.
 * The Model keeps only what is the page's own: whether the grown-up pages are dark. What
 * reaches outside the page (the voice, the theme, the played-games list) is a Command, each behind
 * its own Layer.
 */
import * as stylex from "@stylexjs/stylex"
import { applyTheme } from "@playhouse/ui/theme"
import {
	LEVEL_IDS,
	LEVEL_NAMES,
	gradesFor,
	SUBJECT_LEVELS,
	SUBJECTS_APART,
	type LevelId,
	type SubjectApart,
} from "@playhouse/curriculum"
import { Effect, Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Button } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import { ConfirmDialog } from "@playhouse/uicontext/Dialog"
import { FormField, Input, Select } from "@playhouse/uicontext/FormControls"
import { RadioGroup } from "@playhouse/uicontext/RadioGroup"
import { Account, accountLayer, signOutEverywhere } from "../../account/Account"
import { wordsFor } from "../../account/Client"
import { ps } from "../../components/parentStyles"
import { clearDone, DEFAULT_SETTINGS, type Settings as SettingsValue } from "../../engine/settings"
import { speak } from "../../engine/speech"
import type { Pace } from "../../engine/types"
import { toggleHoliday, mondayOf } from "../../parent/goal"
import { setupOf, withSubject } from "../../state/setup"
import { Done, Settings } from "../atoms"
import { GoalSettings } from "../shared/GrownUpWeek"
import { SettingCheck } from "../shared/SettingCheck"
import { sx } from "../sx"
import { CatchUpCard, lowerGrades } from "./CatchUpCard"

export const PACES: { id: Pace; label: string; help: string }[] = [
	{ id: "gentle", label: "Gentle", help: "5 questions, easiest numbers" },
	{ id: "steady", label: "Steady", help: "6 questions" },
	{ id: "stretch", label: "Stretch", help: "8 questions, 4 choices, bigger numbers" },
]

/** The on-or-off settings that are a plain switch in the settings atom. */
const Toggle = Schema.Literals([
	"sound",
	"reduceMotion",
	"askWhy",
	"questions",
	"selfCheck",
	"letterCues",
	"voiceMeter",
	"timers",
])
type Toggle = typeof Toggle.Type

const SUBJECT_NAMES: Readonly<Record<SubjectApart, string>> = {
	math: "Math",
	english: "Reading and writing",
	world: "Science and history",
}

export const SettingsPageProps = Schema.Struct({
	/** Today's date on this device: the holiday switch is for this week. */
	today: Schema.String,
	/** Whether the grown-up pages are dark when the page opens. */
	dark: Schema.Boolean,
	/** Whether this browser has a built-in voice. */
	speech: Schema.Boolean,
})

export const SettingsPageModel = Schema.Struct({
	dark: Schema.Boolean,
	/** Signing out everywhere: asked about, then on its way. */
	leaving: Schema.Literals(["no", "asking", "sent"]),
	/** Why that didn't work. */
	failed: Schema.NullOr(Schema.String),
})

export const SettingsPageMessage = UiSchema.TaggedEnum({
	ClickedPage: { path: Schema.String },
	ChangedName: { name: Schema.String },
	PickedPace: { pace: Schema.Literals(["gentle", "steady", "stretch"]) },
	PickedSubject: { subject: Schema.Literals(SUBJECTS_APART), level: Schema.Literals(LEVEL_IDS) },
	ChangedRate: { rate: Schema.Finite },
	ClickedTestVoice: {},
	Toggled: { setting: Toggle, on: Schema.Boolean },
	PickedGoal: { days: Schema.Finite },
	ToggledHoliday: {},
	ToggledDark: { on: Schema.Boolean },
	ChangedBreak: { minutes: Schema.Finite },
	ClickedClearPlayed: {},
	ClickedReset: {},
	ClickedSignOutEverywhere: {},
	CancelledSignOut: {},
	ConfirmedSignOut: {},
	FailedSignOut: { words: Schema.String },
	/** Signed out: the app is on its way to starting again. */
	SignedOut: {},
})

type SettingsPageMessage = typeof SettingsPageMessage.Type
type H = Html.H<SettingsPageMessage>

/** Events for the host: open another page of the app. */
export const SettingsPageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

// ---------------------------------------------------------------- Commands

/** Says a hello in the app's voice at the chosen speed. */
export class TestVoice extends Command.Service<TestVoice>()("settings/TestVoice", {
	args: { text: Schema.String, rate: Schema.Finite },
}) {
	static readonly layer = this.toLayer(({ text, rate }) => Effect.sync(() => speak(text, { rate })))
}

/** Makes the grown-up pages dark or light; the theme is saved on this device. */
export class ApplyTheme extends Command.Service<ApplyTheme>()("settings/ApplyTheme", {
	args: { dark: Schema.Boolean },
}) {
	static readonly layer = this.toLayer(({ dark }) =>
		Effect.sync(() => applyTheme(dark ? "dark" : "light")),
	)
}

/** Forgets which practice games were played, in this browser's storage. */
export class ClearPlayed extends Command.Service<ClearPlayed>()("settings/ClearPlayed") {
	static readonly layer = this.toLayer(() => Effect.sync(() => clearDone()))
}

/** Ends the parent's sign-in on every device, then starts the app again, signed out. */
export class SignOutEverywhere extends Command.Service<SignOutEverywhere>()(
	"settings/SignOutEverywhere",
	{ success: SettingsPageMessage },
) {
	static readonly layer = this.toLayer(() =>
		signOutEverywhere.pipe(
			Effect.as(SettingsPageMessage.SignedOut()),
			Effect.catch((error) =>
				Effect.succeed(SettingsPageMessage.FailedSignOut({ words: wordsFor(error) })),
			),
			Effect.provide(accountLayer),
		),
	)
}

// ---------------------------------------------------------------- the page

const styles = stylex.create({
	rate: { width: "100%" },
	number: { maxWidth: 120 },
})

/** The settings with `patch` laid over them, as a write to the settings atom. */
const write = (settings: SettingsValue, patch: Partial<SettingsValue>) =>
	Settings.set({ ...settings, ...patch })

/** The hello the voice test says. */
export const helloText = (name: string) => `Hi${name ? ` ${name}` : ""}! Let's learn and play.`

export const SettingsPageNoDeps = Html.component({
	name: "SettingsPage",
	props: SettingsPageProps,
	model: SettingsPageModel,
	message: SettingsPageMessage,
	events: SettingsPageEvents,
	reads: { settings: Settings, account: Account },
}).make({
	init: ($) => ({ dark: $.props.dark, leaving: "no", failed: null }),
	update: {
		ClickedPage: ($, { path }) => $.emit(SettingsPageEvents.RequestedPage({ path })),
		ChangedName: ($, { name }) => $.run(write($.reads.settings, { name: name.slice(0, 30) })),
		PickedSubject: ($, { subject, level }) =>
			$.run(Settings.set(withSubject($.reads.settings, subject, level))),
		PickedPace: ($, { pace }) => $.run(write($.reads.settings, { pace })),
		ChangedRate: ($, { rate }) =>
			Number.isFinite(rate) ? $.run(write($.reads.settings, { rate })) : $.model,
		ClickedTestVoice: ($) => {
			const { name, rate } = $.reads.settings
			return $.run(TestVoice.make({ text: helloText(name), rate }))
		},
		Toggled: ($, { setting, on }) => $.run(write($.reads.settings, { [setting]: on })),
		PickedGoal: ($, { days }) => $.run(write($.reads.settings, { weeklyGoal: days })),
		ToggledHoliday: ($) => {
			const settings = $.reads.settings
			const holidayWeeks = toggleHoliday(settings.holidayWeeks ?? [], mondayOf($.props.today))
			return $.run(write(settings, { holidayWeeks }))
		},
		ToggledDark: ($, { on }) => $.set({ ...$.model, dark: on }).run(ApplyTheme.make({ dark: on })),
		ChangedBreak: ($, { minutes }) =>
			$.run(
				write($.reads.settings, {
					breakMinutes: Number.isFinite(minutes) ? Math.max(0, minutes) : 0,
				}),
			),
		ClickedClearPlayed: ($) => $.run(ClearPlayed.make({}), Done.set({})),
		// A child in use keeps their name, level and place in the course: only the choices on this page go back.
		ClickedReset: ($) => {
			const { account, settings } = $.reads
			if (account._tag === "SignedOut" || account.device.kid === null)
				return $.run(Settings.set(DEFAULT_SETTINGS))
			const { name, current } = settings
			return $.run(
				Settings.set({
					...DEFAULT_SETTINGS,
					name,
					current,
					setup: setupOf(settings),
				} as SettingsValue),
			)
		},
		ClickedSignOutEverywhere: ($) => ({ ...$.model, leaving: "asking", failed: null }),
		CancelledSignOut: ($) => ({ ...$.model, leaving: "no" }),
		ConfirmedSignOut: ($) =>
			$.model.leaving === "asking"
				? $.set({ ...$.model, leaving: "sent" }).run(SignOutEverywhere.make({}))
				: $.model,
		FailedSignOut: ($, { words }) => ({ ...$.model, leaving: "no", failed: words }),
		SignedOut: ($) => $.model,
	},
	view: (h, model) => {
		const settings = h.reads.settings
		const named = h.reads.account._tag === "SignedIn" && h.reads.account.device.kid !== null
		return sx(h.div, undefined, ps.page).children(
			h.h1("Settings"),
			LinkCard(
				h,
				"Level and starting point",
				'Pick a level by age, or take the short "Where should we start?" check.',
				"Change level or start",
				"setup",
			),
			SubjectCard(h, settings),
			lowerGrades(settings.current.level).length > 0 &&
				CatchUpCard(h, { key: "catch-up", props: { today: h.props.today } }),
			LinkCard(
				h,
				"Record the letter sounds",
				"The app's voice can't say pure letter sounds. Record them once in your voice and the lessons play them. Kept on this device only.",
				"Record sounds",
				"sounds",
			),
			named &&
				LinkCard(
					h,
					"Name used in lessons",
					"Change the first name or nickname on your child's profile. It updates on every device.",
					"Edit child profiles",
					"kids",
				),
			sx(h.div, "settings-form", ps.card, ps.form).children(
				!named &&
					FormField(
						h,
						{ id: "set-name", label: "Child's first name (optional, said in lessons)" },
						(attrs) =>
							Input(h)
								.attrs({ ...attrs, maxlength: "30", autocomplete: "off" })
								.value(settings.name)
								.on("input", ({ value }) => SettingsPageMessage.ChangedName({ name: value })),
					),
				RadioGroup(h, {
					id: "set-pace",
					key: "pace",
					name: "pace",
					label: "Pace",
					value: settings.pace,
					options: PACES.map((p) => ({ value: p.id, label: p.label, description: p.help })),
					onChange: (value) =>
						SettingsPageMessage.PickedPace({ pace: value as "gentle" | "steady" | "stretch" }),
				}),
				FormField(
					h,
					{ id: "set-rate", label: `Voice speed: ${settings.rate.toFixed(2)}` },
					(attrs) =>
						sx(h.input, undefined, styles.rate)
							.attrs({
								...attrs,
								type: "range",
								min: "0.6",
								max: "1.2",
								step: "0.05",
								"aria-valuetext": `${settings.rate.toFixed(2)} times normal speed`,
							})
							.value(String(settings.rate))
							.on("input", ({ value }) => SettingsPageMessage.ChangedRate({ rate: Number(value) })),
				),
				h.div.children(
					Button(h, { tone: "primary", emphasis: "soft" })
						.on("click", SettingsPageMessage.ClickedTestVoice())
						.children("Test the voice"),
				),
				!h.props.speech &&
					sx(h.p, undefined, ps.warn).children(
						"This browser has no built-in voice, so read the prompts aloud.",
					),
				check(h, settings, "sound", "Happy sounds"),
				check(h, settings, "reduceMotion", "Reduce motion (no movement on screens)"),
				check(
					h,
					settings,
					"askWhy",
					'"How do you know?" cards',
					"Now and then after a right answer, a short card suggests a question to ask your child.",
				),
				check(
					h,
					settings,
					"questions",
					'"Questions for you" button in lessons',
					"Opens the lesson's questions to ask while your child plays, without leaving the lesson. In Hand to child it needs a press and hold.",
				),
				check(
					h,
					settings,
					"timers",
					"Timers",
					"Turn this off if a clock upsets your child. The math mix is never timed, and lessons with a timed game say how to play without one. Your agent can change it too. The one-minute read still measures a minute, but your child never sees it.",
				),
				GoalSettings(h, {
					settings,
					today: h.props.today,
					onGoal: (days) => SettingsPageMessage.PickedGoal({ days }),
					onHoliday: SettingsPageMessage.ToggledHoliday(),
				}),
				check(
					h,
					settings,
					"selfCheck",
					"A quick look back after a lesson",
					"At most once a day: did I ask before telling, did I wait, did my child explain? Never scored, with a short summary each week on Today.",
				),
				check(
					h,
					settings,
					"letterCues",
					"Colors for new letter groups",
					"On reading screens, letter groups your child is learning, like sh and th, get a soft color and underline. It fades as they get it.",
				),
				check(
					h,
					settings,
					"voiceMeter",
					'"Keep your voice on" line on blending screens',
					'Adds a "Show my voice" button for you on blending screens. When you tap it, the browser asks to use the microphone, and a line moves with your child\'s voice so they can see it stay on between sounds. It only measures loudness, live. Nothing is recorded, kept or sent, and it never marks your child.',
				),
				SettingCheck(h, {
					id: "set-dark",
					label: "Dark pages for grown-ups (the child's screens stay light)",
					checked: model.dark,
					onToggle: (on) => SettingsPageMessage.ToggledDark({ on }),
				}),
				FormField(
					h,
					{ id: "set-break", label: "Break reminder after (minutes, 0 for off)" },
					(attrs) =>
						Input(h, { style: styles.number })
							.attrs({ ...attrs, type: "number", min: "0", max: "60" })
							.value(String(settings.breakMinutes))
							.on("input", ({ value }) =>
								SettingsPageMessage.ChangedBreak({ minutes: Number(value) }),
							),
				),
				sx(h.p, undefined, ps.small, ps.muted).children(
					"WHO advises no more than 1 hour of screen time a day for ages 2 to 4, and less is better.",
				),
			),
			sx(h.div, undefined, ps.actions).children(
				Button(h, { tone: "primary", emphasis: "soft" })
					.on("click", SettingsPageMessage.ClickedClearPlayed())
					.children("Clear the played-games list"),
				Button(h, { tone: "primary", emphasis: "soft" })
					.on("click", SettingsPageMessage.ClickedReset())
					.children("Reset settings"),
				Button(h, { tone: "primary" })
					.on("click", SettingsPageMessage.ClickedPage({ path: "" }))
					.children("Done"),
			),
			h.reads.account._tag === "SignedIn" && [
				sx(h.div, undefined, ps.card, ps.cta).children(
					sx(h.p, undefined, ps.ctaText).children(
						h.b("Sign out everywhere"),
						sx(h.span, undefined, ps.block, ps.small, ps.muted).children(
							"Lost a device, or left yourself signed in on one? This ends your sign-in on all of them, this one too.",
						),
					),
					Button(h, { tone: "primary", emphasis: "soft" })
						.disabled(model.leaving === "sent")
						.on("click", SettingsPageMessage.ClickedSignOutEverywhere())
						.children("Sign out everywhere"),
				),
				model.failed !== null &&
					sx(h.div, undefined)
						.attr("role", "alert")
						.children(Callout(h, { tone: "danger" }, model.failed)),
				ConfirmDialog(h, {
					open: model.leaving === "asking",
					title: "Sign out everywhere?",
					description:
						"Every device needs a new code from your email to get back in. Each one clears your family's work the next time Playhouse is open there and online, and anything done there that wasn't saved to your account yet is lost. Agents you connected stay connected: disconnect those under Connect an AI assistant.",
					confirmLabel: "Sign out everywhere",
					onCancel: SettingsPageMessage.CancelledSignOut(),
					onConfirm: SettingsPageMessage.ConfirmedSignOut(),
				}),
			],
			sx(h.p, undefined, ps.footnote).children(
				"Settings go with the kid you have picked. Signed out, they stay on this device.",
			),
		)
	},
})

/** A card that leads to another page: what it is, a line on why, and its button. */
function LinkCard(h: H, title: string, text: string, label: string, path: string) {
	return sx(h.div, undefined, ps.card, ps.cta).children(
		sx(h.p, undefined, ps.ctaText).children(
			h.b(title),
			sx(h.span, undefined, ps.block, ps.small, ps.muted).children(text),
		),
		Button(h, { tone: "primary", emphasis: "soft" })
			.on("click", SettingsPageMessage.ClickedPage({ path }))
			.children(label),
	)
}

/** A child can be ahead in one subject and behind in another: each can come from its own grade. */
function SubjectCard(h: H, settings: SettingsValue) {
	const own = settings.current.level
	const { subjects } = setupOf(settings)
	const early = !SUBJECT_LEVELS.includes(own)
	return sx(h.div, undefined, ps.card, ps.form).children(
		h.div.children(
			h.b(early ? "Math from a later grade" : "Each subject's grade"),
			sx(h.p, undefined, ps.small, ps.muted).children(
				early
					? `For a child who knows ${LEVEL_NAMES[own]}'s math already. The letters stay where they are, Today brings both, and nothing already done is lost.`
					: "Ahead in one subject, or needing more time in another? Take it from its own grade. Today and the year's plan follow, and nothing already done is lost.",
			),
		),
		SUBJECTS_APART.filter((subject) => gradesFor(own, subject).length > 0).map((subject) =>
			FormField(h, { id: `set-grade-${subject}`, label: SUBJECT_NAMES[subject] }, (attrs) =>
				Select(h)
					.attrs(attrs)
					.value(subjects?.[subject] ?? own)
					.on("change", ({ value }) =>
						SettingsPageMessage.PickedSubject({ subject, level: value as LevelId }),
					)
					.children(
						(early ? [own, ...gradesFor(own, subject)] : gradesFor(own, subject)).map((id) =>
							h.option.key(id).attr("value", id).children(LEVEL_NAMES[id]),
						),
					),
			),
		),
	)
}

/** One on-or-off setting from the settings atom. */
function check(
	h: H,
	settings: SettingsValue,
	setting: Toggle,
	label: string,
	description?: string,
) {
	// As before: the look back is on unless turned off, the voice line off unless turned on.
	const on =
		setting === "selfCheck"
			? settings.selfCheck !== false
			: setting === "voiceMeter"
				? settings.voiceMeter === true
				: settings[setting]
	return SettingCheck(h, {
		id: `set-${setting}`,
		label,
		description,
		checked: on,
		onToggle: (checked) => SettingsPageMessage.Toggled({ setting, on: checked }),
	})
}

/** The page with its Commands' Layers; the host provides the AtomRegistry. */
export const SettingsPage = SettingsPageNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(TestVoice.layer, ApplyTheme.layer, ClearPlayed.layer, SignOutEverywhere.layer),
	),
)
