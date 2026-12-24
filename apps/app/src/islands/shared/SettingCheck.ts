/**
 * One on-or-off setting for the grown-up: uicontext's Checkbox with its label beside it and, when
 * there is one, a line under it that says what it does. FormField wires them together, so the label
 * names the box and the line describes it.
 *
 *   SettingCheck(h, { id: "set-sound", label: "Happy sounds", checked, onToggle: (on) => Msg.Toggled({ on }) })
 */
import type { Html } from "effect/ui/html"
import { Checkbox } from "@playhouse/uicontext/Checkbox"
import { FormField } from "@playhouse/uicontext/FormControls"

export interface SettingCheckOptions<M> {
	/** The box's id, also its key among the page's checkboxes. */
	readonly id: string
	readonly label: string
	/** What it does, under the label. */
	readonly description?: string | undefined
	readonly checked: boolean
	readonly onToggle: (checked: boolean) => M
}

export const SettingCheck = <M>(h: Html.H<M>, options: SettingCheckOptions<M>) =>
	FormField(
		h,
		{
			id: options.id,
			label: options.label,
			description: options.description,
			layout: "inline",
		},
		(field) =>
			Checkbox(h, {
				key: options.id,
				checked: options.checked,
				onToggle: options.onToggle,
				field,
			}),
	)
