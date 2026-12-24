/**
 * "Your week": the grown-up's own card on Today, for Effect
 * UI pages. A calm count of practice days toward the weekly goal the parent picked, with holiday
 * weeks, and a gentle summary of the week's look-backs after lessons. Never shown to the child: no
 * streaks, points or rewards. GoalSettings is the goal's part of the Settings page.
 *
 *   GrownUpWeek(h, { settings, attempts, played, selfChecks, today, onHoliday: (monday) => Msg.ClickedHoliday({ monday }) })
 *   GoalSettings(h, { settings, today, onGoal: (days) => Msg.PickedGoal({ days }), onHoliday: Msg.ToggledHoliday() })
 */
import type { Html } from "effect/ui/html"
import { Button } from "@playhouse/uicontext/Button"
import { Progress } from "@playhouse/uicontext/Progress"
import { RadioGroup } from "@playhouse/uicontext/RadioGroup"
import { ps } from "../../components/parentStyles"
import { addDays, type Attempt } from "../../engine/mastery"
import type { Played } from "../../engine/played"
import type { Settings } from "../../engine/settings"
import { selfCheckText, selfCheckWeek, type SelfCheck } from "../../engine/selfcheck"
import { GOAL_CHOICES, goalText, mondayOf, weekGoal } from "../../parent/goal"
import type { LogEntry } from "@playhouse/curriculum"
import { sx } from "../sx"
import { SettingCheck } from "./SettingCheck"

export interface GrownUpWeekOptions<M> {
	readonly settings: Settings
	readonly attempts: Attempt[]
	readonly played: Played
	/** What was ticked on Today (engine/log.ts). */
	readonly log?: readonly LogEntry[] | undefined
	/** The grown-up's look-backs after lessons (engine/selfcheck.ts). */
	readonly selfChecks: SelfCheck[]
	/** Today, as YYYY-MM-DD. */
	readonly today: string
	/** The message that marks the week starting on `monday` as a holiday, or counts it again. */
	readonly onHoliday?: ((monday: string) => M) | undefined
}

/** The card, or nothing when there is no goal and no look-back this week. */
export const GrownUpWeek = <M>(h: Html.H<M>, options: GrownUpWeekOptions<M>) => {
	const { settings, attempts, played, log, selfChecks, today, onHoliday } = options
	const goal = weekGoal(settings, attempts, played, today, log)
	const monday = mondayOf(today)
	const looked = selfCheckText(selfCheckWeek(selfChecks, monday, addDays(monday, 6)))
	if (!goal && !looked) return null
	return sx(h.section, "grown-up-week", ps.card)
		.attr("aria-labelledby", "your-week-title")
		.children(
			sx(h.h2, undefined, ps.subTitle).id("your-week-title").children("Your week"),
			sx(h.p, undefined, ps.small, ps.muted).children(
				"Just for you, never shown to your child. Short and regular matters more than long.",
			),
			goal && !goal.holiday
				? Progress(h, {
						key: "week-goal",
						label: `${goal.done} of ${goal.target} practice days this week`,
						hideLabel: true,
						showValue: false,
						value: Math.min(goal.done, goal.target),
						max: goal.target,
						valueText: `${goal.done} of ${goal.target} days`,
						tone: "success",
					})
				: null,
			goal ? h.p.attr("data-testid", "week-goal").children(goalText(goal)) : null,
			looked
				? h.p.attr("data-testid", "week-look-back").children(h.b("Looking back:"), ` ${looked}`)
				: null,
			sx(h.div, undefined, ps.actions).children(
				goal && onHoliday
					? Button(h, { tone: "primary", emphasis: "soft" })
							.on("click", onHoliday(goal.monday))
							.children(goal.holiday ? "Count this week again" : "Mark this week as a holiday")
					: null,
				h.a.attr("href", "#/settings").children(goal ? "Change the goal" : "Set a weekly goal"),
			),
		)
}

export interface GoalSettingsOptions<M> {
	readonly settings: Settings
	/** Today, as YYYY-MM-DD: the holiday switch is for this week. */
	readonly today: string
	/** The message that sets the goal to `days` a week (0 for off). */
	readonly onGoal: (days: number) => M
	/** The message that marks this week as a holiday, or counts it again. */
	readonly onHoliday: M
}

/** The goal and this week's holiday, for the Settings page. */
export const GoalSettings = <M>(h: Html.H<M>, options: GoalSettingsOptions<M>) => {
	const { settings, today } = options
	const monday = mondayOf(today)
	const goal = settings.weeklyGoal ?? 0
	return [
		RadioGroup(h, {
			id: "weekly-goal",
			key: "weekly-goal",
			name: "weekly-goal",
			label: "Weekly practice goal (for you, never shown to your child)",
			value: goal <= 0 ? "0" : String(goal),
			options: [
				{ value: "0", label: "Off" },
				...GOAL_CHOICES.map((n) => ({ value: String(n), label: `${n} days a week` })),
			],
			onChange: (value) => options.onGoal(Number(value)),
		}),
		SettingCheck(h, {
			id: "holiday-week",
			label: "This week is a holiday",
			description: "A holiday week doesn't count toward the goal.",
			checked: (settings.holidayWeeks ?? []).includes(monday),
			onToggle: () => options.onHoliday,
		}),
	]
}
