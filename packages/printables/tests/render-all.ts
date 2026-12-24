#!/usr/bin/env bun
/**
 * Render every worksheet kind and every manipulative once per level, for eyeballing and for QA's
 * pdf_checks.py:  bun run tests/render-all.ts [outDir]  ->  <outDir>/<level>/<level>-all-pages.pdf
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { LEVEL_IDS, type LevelId, type PrintableSpec } from "@playhouse/curriculum"
import { finish } from "../src/pack"
import { createDoc } from "../src/page"
import { renderSpec } from "../src/renderers"
import { ALL_MANIPULATIVES, ALL_SPECS, CUSTOM_MANIPULATIVES } from "./fixture"

export async function renderAll(level: LevelId): Promise<Buffer> {
	const doc = createDoc(`${level} all pages`)
	const specs: PrintableSpec[] = [
		...Object.values(ALL_SPECS),
		...ALL_MANIPULATIVES,
		...CUSTOM_MANIPULATIVES,
		{ kind: "manipulative", item: "number-line", numbers: [0, 30] },
	]
	specs.forEach((s, i) =>
		renderSpec({ doc, level, seed: `all-${i}`, label: `${level.toUpperCase()} · all pages` }, s),
	)
	return finish(doc)
}

if (import.meta.main) {
	const out = resolve(process.argv[2] ?? "out/all-pages")
	for (const level of LEVEL_IDS) {
		mkdirSync(join(out, level), { recursive: true })
		const p = join(out, level, `${level}-all-pages.pdf`)
		writeFileSync(p, await renderAll(level))
		console.log(`wrote ${p}`)
	}
}
