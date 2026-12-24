/**
 * Small readers for parsed source (JSON, YAML front matter) that the importers share. Source is never trusted:
 * every reader takes `unknown` and falls back to an empty value instead of throwing.
 */

/** A parsed JSON or YAML object whose fields have not been checked yet. */
export type Raw = Record<string, unknown>

/** A plain object (not null, not an array). */
export const isObj = (v: unknown): v is Raw =>
	typeof v === "object" && v !== null && !Array.isArray(v)

/** The value if it is a plain object, else an empty one. */
export const obj = (v: unknown): Raw => (isObj(v) ? v : {})

/** The value if it is an array, else an empty one. */
export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** The plain objects in an array, skipping anything else. */
export const objs = (v: unknown): Raw[] => list(v).filter(isObj)
