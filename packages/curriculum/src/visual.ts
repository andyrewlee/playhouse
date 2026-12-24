/** The schema of a `Visual` (course.ts): apart from schema.ts, so the game blocks can use it too. */
import * as Schema from "effect/Schema"
import { ModelSchema } from "./models"

const opt = Schema.optionalKey

export const VisualSchema = Schema.Struct({
	picture: opt(Schema.String),
	letter: opt(Schema.String),
	numeral: opt(Schema.Union([Schema.Finite, Schema.String])),
	dots: opt(Schema.Finite),
	shape: opt(Schema.String),
	token: opt(Schema.String),
	text: opt(Schema.String),
	model: opt(ModelSchema),
	size: opt(Schema.Finite),
	rotate: opt(Schema.Finite),
})
