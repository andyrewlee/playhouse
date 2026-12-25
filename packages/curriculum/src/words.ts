/** A lesson's words to use, each with what it means there. */
import type { CourseLesson, CourseUnit, UnitWord } from "./course"

const find = (words: readonly UnitWord[] | undefined, word: string) =>
	words?.find((each) => each.word.toLowerCase() === word.toLowerCase())?.meaning

/**
 * The lesson's words in its own order. The meaning is the lesson's own when it has one, and otherwise
 * the one its unit gives. A word has none when nobody wrote one, such as a word a family added.
 */
export const lessonWords = (
	lesson: Pick<CourseLesson, "vocabulary" | "words">,
	unit: Pick<CourseUnit, "words"> | undefined,
): { word: string; meaning: string | undefined }[] =>
	lesson.vocabulary.map((word) => ({
		word,
		meaning: find(lesson.words, word) ?? find(unit?.words, word),
	}))
