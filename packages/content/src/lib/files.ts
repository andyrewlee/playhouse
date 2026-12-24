/**
 * Read-only file access for the importers.
 *
 * The importers are plain synchronous parsers. They read through this interface instead of node:fs, so the build can
 * load the content tree once with Effect's FileSystem (see ../pipeline.ts) and hand them an in-memory snapshot, while
 * tests and scripts can still point them at a folder on disk with `diskFiles`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { basename, dirname, join } from "node:path"

export interface ContentFiles {
	exists(path: string): boolean
	isDirectory(path: string): boolean
	/** Entry names in a directory, sorted; empty when it doesn't exist. */
	list(dir: string): string[]
	/** File contents as UTF-8. Throws when the file is missing or wasn't loaded as text. */
	readText(path: string): string
}

/** Straight from disk, synchronously. */
export const diskFiles: ContentFiles = {
	exists: (p) => existsSync(p),
	isDirectory: (p) => existsSync(p) && statSync(p).isDirectory(),
	list: (d) => (existsSync(d) && statSync(d).isDirectory() ? readdirSync(d).sort() : []),
	readText: (p) => readFileSync(p, "utf8"),
}

/** Files whose text the snapshot keeps. Everything else (PDFs, pictures) is only known to exist. */
export const TEXT_FILE = /\.(md|markdown|json|ya?ml|txt|csv|tsv)$/i

export interface Snapshot {
	/** Absolute path to text contents, or null for a binary file that exists. */
	readonly files: ReadonlyMap<string, string | null>
	/** Absolute directory path to its sorted entry names. */
	readonly dirs: ReadonlyMap<string, readonly string[]>
}

/** An in-memory tree, as loaded by ContentSource. */
export function snapshotFiles(snapshot: Snapshot): ContentFiles {
	const norm = (p: string) => p.replace(/[\\/]+$/, "")
	return {
		exists: (p) => snapshot.files.has(norm(p)) || snapshot.dirs.has(norm(p)),
		isDirectory: (p) => snapshot.dirs.has(norm(p)),
		list: (d) => [...(snapshot.dirs.get(norm(d)) ?? [])],
		readText: (p) => {
			const t = snapshot.files.get(norm(p))
			if (t == null) {
				throw new Error(
					snapshot.files.has(norm(p)) ? `${p} is not a text file` : `ENOENT: no such file, ${p}`,
				)
			}
			return t
		},
	}
}

/** Recursively list files under dir matching a predicate, in sorted order. */
export function walkFiles(
	files: ContentFiles,
	dir: string,
	pred: (p: string) => boolean = () => true,
): string[] {
	const out: string[] = []
	for (const name of files.list(dir)) {
		const p = join(dir, name)
		if (files.isDirectory(p)) out.push(...walkFiles(files, p, pred))
		else if (pred(p)) out.push(p)
	}
	return out
}

/** An in-memory tree from absolute file paths (text, or null for a file only known to exist), folders included. */
export function memoryFiles(entries: Iterable<readonly [string, string | null]>): ContentFiles {
	const files = new Map<string, string | null>(entries)
	const dirs = new Map<string, string[]>()
	for (const path of files.keys())
		for (
			let child = path, parent = dirname(child);
			child !== parent;
			child = parent, parent = dirname(parent)
		) {
			const names = dirs.get(parent) ?? []
			const name = basename(child)
			if (!names.includes(name)) names.push(name)
			dirs.set(parent, names)
		}
	for (const names of dirs.values()) names.sort()
	return snapshotFiles({ files, dirs })
}
