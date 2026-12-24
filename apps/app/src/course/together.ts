/** A level's books and its weeks of art, music and moving, in a file of its own that one page asks for. */
import { applyFamilyToTogether, type LevelId, type Together } from "@playhouse/curriculum"
import { FAMILY } from "./family"

type Loader = (level: LevelId) => Promise<Together>
let loader: Loader = (level) => Promise.reject(new Error(`No books were built for level ${level}.`))

export const setTogetherLoader = (load: Loader): void => {
	loader = load
}
/** With the weeks the family changed. */
export const loadTogether: Loader = (level) =>
	loader(level).then((together) => applyFamilyToTogether(together, level, FAMILY))
