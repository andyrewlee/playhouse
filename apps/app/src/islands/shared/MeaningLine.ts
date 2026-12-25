/** What a one-minute read's number means and what to do next (engine/fluency.ts), for the parent. */
import type { LevelId } from "@playhouse/curriculum"
import type { Html } from "effect/ui/html"
import type { Meaning } from "../../engine/fluency"

export const MeaningLine = <M>(h: Html.H<M>, level: LevelId, meaning: Meaning) =>
	h.p.children(
		meaning.text,
		meaning.guide && " ",
		meaning.guide &&
			h.a.attr("href", `#/level/${level}?at=slow-reading`).children("When reading is slow to come"),
	)
