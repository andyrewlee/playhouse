import { normalizeStandard } from "@playhouse/curriculum"
import { relative } from "node:path"
import { diskFiles, walkFiles, type ContentFiles } from "./files"

/** Normalize a list of standard codes; unknown ones are returned separately so importers can report them. */
export function normalizeCodes(raw: unknown): { codes: string[]; unknown: string[] } {
	const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[,\s]+/) : []
	const codes: string[] = []
	const unknown: string[] = []
	for (const r of list) {
		if (typeof r !== "string" || !r.trim()) continue
		const n = normalizeStandard(r)
		if (n) {
			if (!codes.includes(n)) codes.push(n)
			continue
		}
		// A parent code with lettered parts (K.CC.4, RF.K.2) stands for all of its parts.
		const parts = expandParent(r.trim())
		if (parts.length) {
			for (const p of parts) if (!codes.includes(p)) codes.push(p)
		} else unknown.push(r)
	}
	return { codes, unknown }
}

function expandParent(code: string): string[] {
	if (!/\d$/.test(code)) return []
	const out: string[] = []
	for (const letter of "abcdef") {
		const n = normalizeStandard(code + letter)
		if (!n) break
		out.push(n)
	}
	return out
}

/** Recursively list files under dir matching a predicate. */
export function walk(
	dir: string,
	pred: (p: string) => boolean = () => true,
	files: ContentFiles = diskFiles,
): string[] {
	return walkFiles(files, dir, pred)
}

/** Path relative to the repo root, with forward slashes. */
export function repoPath(repoRoot: string, p: string): string {
	return relative(repoRoot, p).split("\\").join("/")
}

/** Warnings collected while importing, printed by the build and checked by tests. */
export class ImportReport {
	warnings: string[] = []
	warn(msg: string) {
		this.warnings.push(msg)
	}
}

/** `{ [key]: value }` when value is defined, else `{}`: spread it to set an optional field only when it has a value. */
export const optional = <K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } =>
	value === undefined ? {} : ({ [key]: value } as { [P in K]?: V })
