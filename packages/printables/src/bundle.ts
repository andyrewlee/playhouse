/**
 * One student file per unit: the level teams' rendered pages merged in teaching order.
 *
 *   out/print/<level>/<unit-id>-student-pages.pdf
 *
 * Each lesson's printablePdfs come in lesson order, each followed by the lesson's own drawn pages
 * (a family's worksheets, `pages`), then the unit's manipulativePdfs and its drawn pages, so a
 * grown-up prints one file and has everything for the unit. Paths are repo-relative (content/...);
 * drawn pages are listed as `drawn:<lesson or unit id>`.
 * A file that isn't there yet is skipped and reported; a unit with no pages at all writes nothing.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { PDFDocument } from "pdf-lib"
import {
	LEVEL_NAMES,
	type CourseLevel,
	type CourseUnit,
	type LearnerProfile,
	type PrintableSpec,
} from "@playhouse/curriculum"
import { REPO_ROOT, lessonsInOrder } from "./course"
import { renderPages } from "./family"

export interface BundlePart {
	/** Repo-relative source path. */
	source: string
	lessonId?: string | undefined
	/** First and last page in the bundle, 1 based. */
	start: number
	end: number
}

export interface BundleResult {
	/** Absolute path written, or null when the unit had no pages to merge. */
	path: string | null
	pages: number
	parts: BundlePart[]
	/** Listed files that don't exist (yet). */
	missing: string[]
	/** Files that exist but couldn't be read as PDFs. */
	unreadable: string[]
}

export function studentPagesName(unit: CourseUnit): string {
	return `${unit.id}-student-pages.pdf`
}

/** The source name of a lesson's or unit's drawn pages in a bundle. */
export const drawnSource = (id: string): string => `drawn:${id}`

export interface BundleSource {
	source: string
	lessonId?: string
	/** Pages to draw instead of a file to read. */
	pages?: PrintableSpec[]
}

/** What a unit's bundle is built from, in print order, without repeats. */
export function bundleSources(unit: CourseUnit): BundleSource[] {
	const seen = new Set<string>()
	const out: BundleSource[] = []
	for (const l of lessonsInOrder(unit)) {
		for (const p of l.printablePdfs)
			if (!seen.has(p)) {
				seen.add(p)
				out.push({ source: p, lessonId: l.id })
			}
		if (l.pages?.length) out.push({ source: drawnSource(l.id), lessonId: l.id, pages: l.pages })
	}
	for (const p of unit.manipulativePdfs)
		if (!seen.has(p)) {
			seen.add(p)
			out.push({ source: p })
		}
	if (unit.pages?.length) out.push({ source: drawnSource(unit.id), pages: unit.pages })
	return out
}

/** Merge a unit's student PDFs into `outFile`. */
export async function bundleUnit(
	level: CourseLevel,
	unit: CourseUnit,
	outFile: string,
	repoRoot = REPO_ROOT,
	profile?: LearnerProfile,
): Promise<BundleResult> {
	const merged = await PDFDocument.create()
	merged.setTitle(`${LEVEL_NAMES[level.id]} Unit ${unit.number}: ${unit.title} · Student pages`)
	merged.setAuthor("Playhouse")
	merged.setCreator("@playhouse/printables")
	const parts: BundlePart[] = []
	const missing: string[] = []
	const unreadable: string[] = []
	const label = `${LEVEL_NAMES[level.id]} · Unit ${unit.number}`
	for (const { source, lessonId, pages: drawn } of bundleSources(unit)) {
		let src: PDFDocument
		if (drawn) {
			try {
				src = await PDFDocument.load(
					await renderPages(level.id, label, drawn, { profile, seed: source }),
				)
			} catch {
				unreadable.push(source)
				continue
			}
		} else {
			const abs = join(repoRoot, source)
			if (!existsSync(abs)) {
				missing.push(source)
				continue
			}
			try {
				src = await PDFDocument.load(readFileSync(abs), { ignoreEncryption: true })
			} catch {
				unreadable.push(source)
				continue
			}
		}
		const pages = await merged.copyPages(src, src.getPageIndices())
		if (!pages.length) continue
		const start = merged.getPageCount() + 1
		for (const p of pages) merged.addPage(p)
		parts.push({ source, lessonId, start, end: merged.getPageCount() })
	}
	const pages = merged.getPageCount()
	if (!pages) return { path: null, pages: 0, parts, missing, unreadable }
	writeFileSync(outFile, await merged.save())
	return { path: outFile, pages, parts, missing, unreadable }
}
