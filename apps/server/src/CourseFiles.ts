import type { LevelId, PrintableSpec } from "@playhouse/curriculum"
import { renderPages } from "@playhouse/printables/draw-pages"
import type { OwnPictures } from "@playhouse/printables/own-pictures"
import { FONT_FILES, useFonts } from "@playhouse/printables/fonts"
import { makeCourses } from "./Courses.ts"

/** The server's own static files (tools/server-files.ts puts them together); nobody else can ask for them. */
export interface FilesEnv {
	readonly ASSETS: { readonly fetch: (request: Request) => Promise<Response> }
}

/** One set per isolate: every family's object on it reads the same course. */
let shared: ReturnType<typeof make> | undefined

const make = (env: FilesEnv) => {
	const read = async (name: string) => {
		const response = await env.ASSETS.fetch(new Request(`https://files.internal/${name}`))
		if (!response.ok) throw new Error(`The server's file ${name} can't be read: ${response.status}`)
		return response
	}
	const once = <A>(work: () => Promise<A>) => {
		let kept: Promise<A> | undefined
		return () =>
			(kept ??= work().catch((error: unknown) => {
				kept = undefined
				throw error
			}))
	}
	const font = async (name: string) =>
		new Uint8Array(await (await read(`fonts/${name}`)).arrayBuffer())
	const fonts = once(async () => {
		const [childRegular, childBold, adultRegular, adultBold] = await Promise.all([
			font(FONT_FILES.childRegular),
			font(FONT_FILES.childBold),
			font(FONT_FILES.adultRegular),
			font(FONT_FILES.adultBold),
		])
		useFonts({
			child: { regular: childRegular, bold: childBold },
			adult: { regular: adultRegular, bold: adultBold },
		})
	})
	const courses = makeCourses({ json: async (name) => (await read(name)).json() })
	return {
		courses,
		screenTypes: once(async () => (await read("screen-types.md")).text()),
		draw: async (
			level: LevelId,
			id: string,
			pages: PrintableSpec[],
			pictures: OwnPictures,
			/** The family's own name for the lesson or unit, when they gave it one. */
			title?: string,
		): Promise<Uint8Array> => {
			await fonts()
			const label = await courses.pageName(level, id, title)
			return renderPages(level, label, pages, { pictures, seed: id })
		},
		/** The course's worksheet pages for a lesson, as written: a small file for each unit. */
		coursePages: async (lesson: string): Promise<unknown> => {
			const unit = /^\w+-\w+/u.exec(lesson.trim())?.[0]
			if (unit === undefined) return undefined
			const response = await env.ASSETS.fetch(
				new Request(`https://files.internal/pages/${unit}.json`),
			)
			if (!response.ok) return undefined
			return ((await response.json()) as Record<string, unknown>)[lesson.trim()]
		},
	}
}

export type CourseFiles = ReturnType<typeof make>

export const courseFiles = (env: FilesEnv) => (shared ??= make(env))
