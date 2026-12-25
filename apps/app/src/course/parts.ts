/**
 * Each level's part of the course, loaded one level at a time.
 *
 * The app bundles an outline of the whole course (course/data.ts): every level, unit and lesson,
 * with what only that level's pages read left out (as empty strings and lists, and no screens). That
 * part (the grown-up's prose, the screens the child plays, the check items, and what only a lesson's
 * or unit's own page shows: the "I can" line, printable and manipulative PDFs and the source path)
 * is most of the course, so it
 * comes in one file per level (`level-<id>.json`, made by the content build with @playhouse/curriculum's
 * splitCourse) and is loaded when a page needs that level.
 *
 * `LevelGate` (shell/LevelGate.ts) holds a page back until the levels it needs are loaded
 * (`levelsForPage`): the child's current level, any level, unit or lesson named in the address, the
 * levels of the lessons the child has already tried (the review schedule and the letter seeds look
 * back at them), and the levels a page always reads (the one-minute read uses K3's books). So no page
 * renders a lesson whose part hasn't arrived, and pure code (plan.ts, review.ts, seeds.ts) keeps
 * reading `lesson.interactive`, `lesson.checks` and `lesson.teacherEdition` as before.
 *
 * Where the parts come from is set once at start-up: main.ts registers the built files
 * (course/level-chunks.ts), and the tests' preload adds every part straight from disk. A new level
 * needs no change here: its part is found by its id.
 */
import {
	applyFamilyToPart,
	applyLevelPart,
	type FamilyEdits,
	type LevelId,
	type LevelPart,
} from "@playhouse/curriculum"
import { addOfficialText } from "../engine/standards"
import { COURSE, type CourseIndex } from "./data"
import { FAMILY } from "./family"

export type PartLoader = (level: LevelId) => Promise<LevelPart>

export class LevelParts {
	private loader: PartLoader | null = null
	private readonly ready = new Set<string>()
	private readonly pending = new Map<string, Promise<void>>()
	private readonly failures = new Map<string, unknown>()
	private readonly listeners = new Set<() => void>()
	private version = 0

	/** `family`: the family's own changes, laid over each part as it arrives (course/family.ts). */
	constructor(
		private readonly index: CourseIndex,
		private readonly family: FamilyEdits | null = null,
	) {}

	/** Where parts come from (set once at start-up). */
	setLoader(loader: PartLoader): void {
		this.loader = loader
	}

	/** A level's part as the course has it, without the family's changes. */
	asWritten(level: LevelId): Promise<LevelPart> {
		return this.loader?.(level) ?? Promise.reject(new Error("No level loader is set."))
	}

	/** Put a level's part into the course, in place. */
	add(part: LevelPart): void {
		const level = this.index.levels.get(part.level)
		if (level && !this.index.samples.has(part.level))
			applyLevelPart(level, applyFamilyToPart(part, this.family))
		addOfficialText(part.official)
		this.ready.add(part.level)
		this.failures.delete(part.level)
		this.changed()
	}

	/**
	 * True when the level's part is in the course. A sample level carries its own part, and a level
	 * this build doesn't have has none to load, so both count as ready.
	 */
	isReady(level: string): boolean {
		return (
			this.ready.has(level) ||
			this.index.samples.has(level as LevelId) ||
			!this.index.levels.has(level)
		)
	}

	/** The error from the last try at loading the level, if it failed. */
	failure(level: string): unknown {
		return this.failures.get(level)
	}

	/** Load the levels that aren't ready yet; resolves when all are in (or one has failed). */
	load(levels: Iterable<string>): Promise<void> {
		const waits: Promise<void>[] = []
		for (const level of levels) {
			if (this.isReady(level)) continue
			waits.push(this.pending.get(level) ?? this.start(level as LevelId))
		}
		return Promise.all(waits).then(() => undefined)
	}

	private start(level: LevelId): Promise<void> {
		const loader = this.loader
		const run = (loader ? loader(level) : Promise.reject(new Error("No level loader is set.")))
			.then((part) => this.add(part))
			.catch((e: unknown) => {
				this.failures.set(level, e)
				this.changed()
			})
			.finally(() => this.pending.delete(level))
		this.pending.set(level, run)
		this.failures.delete(level)
		this.changed()
		return run
	}

	/** For useSyncExternalStore: a number that changes whenever a part arrives or fails. */
	readonly snapshot = (): number => this.version

	readonly subscribe = (listener: () => void): (() => void) => {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	private changed(): void {
		this.version += 1
		for (const l of this.listeners) l()
	}
}

/** The app's one store, over the bundled course. */
export const PARTS = new LevelParts(COURSE, FAMILY)

/** Pages that always read a level of their own, by the first part of the address. */
export const PAGE_LEVELS: Readonly<Record<string, readonly string[]>> = {
	// The one-minute read suggests a book from K3's lessons, whatever the child's level.
	"one-minute-read": ["k3"],
}

/**
 * The levels a page needs: the child's current level, every level, unit or lesson named in the
 * address (`/lesson/g2-m03-l4`, `/unit/k3-m01`, `/level/k2`, `/play/k1/2/1/0`...), the levels of
 * the lessons the child has tried (`tried`: lesson ids from the attempt log and the played marks),
 * and the page's own levels (`PAGE_LEVELS`). In the order first met, without repeats.
 */
export function levelsForPage(
	pathname: string,
	current: string | undefined,
	tried: Iterable<string> = [],
	index: CourseIndex = COURSE,
): string[] {
	const out = new Set<string>()
	if (current) out.add(current)
	const parts = pathname
		.split("/")
		.filter(Boolean)
		.map((raw) => decodeURIComponent(raw))
	for (const part of parts) {
		const level =
			index.levels.get(part)?.id ?? index.units.get(part)?.level ?? index.lessons.get(part)?.level
		if (level) out.add(level)
	}
	for (const level of PAGE_LEVELS[parts[0] ?? ""] ?? []) out.add(level)
	for (const id of tried) {
		const level = index.lessons.get(id)?.level
		if (level) out.add(level)
	}
	return [...out]
}
