/** A quiet note, once reading checks keep coming back "Not yet", that points to what to change and who to ask. */
import type { LevelId } from "@playhouse/curriculum"
import { Callout } from "@playhouse/uicontext/Callout"
import type { Html } from "effect/ui/html"
import type { Progress } from "../../engine/progress"
import { ps } from "../../components/parentStyles"
import { readingIsSlow } from "../../parent/slowReading"
import { sx } from "../sx"

export const SlowReading = <M>(h: Html.H<M>, progress: Progress, level: LevelId) =>
	readingIsSlow(progress, level)
		? sx(h.div, undefined, ps.header).children(
				Callout(h, { tone: "info", title: "Reading is taking a while" }, [
					"The latest reading checks came back mostly \"Not yet\". That's common, and it isn't your fault or your child's. ",
					h.a
						.attr("href", `#/level/${level}?at=slow-reading`)
						.children("What to change this week, and when to ask for help"),
				]).attr("role", "note"),
			)
		: null
