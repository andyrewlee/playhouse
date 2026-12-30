import type { CourseLesson, Screen } from "@playhouse/curriculum"

/**
 * Whether a question can be asked on its own. A game takes a lesson's questions out of the lesson and mixes
 * them up, so a child meets them without the story they were read, the chart they had just looked at or
 * the screen before. A question that leans on one of those is left out of games; the lesson still asks it.
 */

/** The picture, the chart or the word was on another screen. A question that brings its picture may say so. */
const ANOTHER_SCREEN =
	/^think back\b|you heard\.$|^tap the pictures?\.$|(goes with|for) (the|this) picture\?$|^us(e|ing) the (table|graph|chart|map|diagram)\b|\bin the picture\b|same order as the story|^(tap|find) its\b|\bpicture \d|\btable numbers\b|\bin the other \w+\?$|^so why\b|^besides \w+, what else\b|^which form shows\b/i

/** What was read is asked about: nothing told in the question itself makes up for that. */
const ABOUT_THE_TEXT =
	/\b(never|doesn't) says? it outright|\busing the (article|text|story)\b|\bwhich quote\b|\bfrom the (story|book|poem|play|article|text)\b|\bwhich book told\b|\b(did|do) both (stories|texts|versions|books|tales|passages)\b|^remember .*\bstory\b|\bbook \d\b|\b(behind|under|inside) something\.|\bremembers? most\b|\bwho liked to\b|\bwhat did \w+ (add|ask about)\?|\bput clues together\b|^where does each (sentence|fact|detail) come from\b|\bwhich (tale|story|text|version) (does|gives) each\b|\bright there in one sentence\b|\bdo(es)? the (story|text|article) tell us\b|^who tells you\b|^which format gives you\b|\bdoes the piece\b|\b(from|in) the essay\b|\bthe reader works out\b|^who uses each fact\b|\bwhat does \w+['’]s rule tell\b|^who\b[^?]* at the end\?|^put \w+['’]s (story|day|trip) in order\b/i

/** A story, an article or a chart is named, but not told. */
const NAMES_A_TEXT =
	/\b(the|our|your|this|her|his|their|both) (\w+ )?(story|stories|poem|poems|article|passage|text|texts|play|narrator|section|paragraph)\b(?! of\b)|\bthe author('s point|'s big idea about| gives?)\b|\b(about|in|from) (the|our) (\w+ )?book\b|\bon the (same )?(\w+ )?(chart|graph|table|map|timeline)\b(?! of\b)/i

/** Somebody did something, or it happened: only who heard about it can say. */
const PAST =
	/^((who|what|where|when|why|how|which)\b.*\b(did|was|were|had|could|happened|made|came|grew|got)|who ([a-z]{3,}ed|is (in|on|under)|ran|hid|gave|sat|took|found|said|told|went|won|lost|ate|saw|fell|kept|left)) |^who [a-z]{3,}ed\?/i

/** The same in a math lesson, where "which could be true" and "how many were left" are the math. */
const SOMEBODY_DID =
	/^((who|where|when) (did|was|were)\b|(what|which)\b.* did\b|who [a-z]{3,}ed\b)/i

/** The parts, the people and the happenings of a story or an article that isn't named. */
const ITS_PARTS =
	/\bwhich (story|text(?! feature)|tale|scene|author|narrator|telling|company|point|main idea|central idea)\b|^which version (gives|lets|tells)\b|\b(each|key) (setting )?(detail|moment|scene|event)\b|\b(events|moments|clues) in\b|^who (would|is telling)\b|\bhow (are|were) (the|they)\b|\bthe beginning or the ending\b|\bfrom the pictures\b|\bthe paragraphs\b|\bthe (central|main) idea\b|\b(does|did) the author\b|\bthe author (did|answers?|concludes)\b/i

/** Something of somebody's that was read or shown: "Put Pip's pages in order." */
const SOMEBODYS = /['’]s (story|walk|pages|picture|poem|trip|day|line|report)\b/i

/** A count of people nobody has counted here. */
const PEOPLE_COUNTED = /^how many (kids|children|people|friends|votes)\b/i

/** "Tap", "Sort them", "Listen to the question": telling a child what to do says nothing about the answer. */
const TO_DO =
	/^(now |a question about|compare|quick look|quick check|help|tap|put|sort|find|choose|pick|think|listen|answer|order|match|look|read|show|say|use|remember|act|start|get ready)\b/i

const SENTENCES = /(?<=[.!?])\s+/

/** The sentences that tell something, and those that ask. */
function parts(say: string): { tells: boolean; asks: string[] } {
	const all = say.split(SENTENCES).filter(Boolean)
	const asks = all.filter((sentence) => sentence.endsWith("?"))
	const tells =
		// "Read: Marco thought for a minute." and "We ___ in the pool." bring what they ask about along
		/: |_{2,}|["“'‘][^"”'’]{2,}["”'’]/.test(say) ||
		all.some(
			(sentence) => !/(\?|\.\.\.)$/.test(sentence) && !TO_DO.test(sentence) && /\w/.test(sentence),
		)
	return { tells, asks }
}

/** A name, or the title of something read: a capital letter in the middle of a sentence. */
const NAME =
	/(?<=[a-z,'’] )(?!(I|English|Greek|Latin|Grandma|Teddy|Which|Who|What|Where|How|Is|Tap)\b)[A-Z][a-z]+/

/** `withPicture` for a question that brings the picture, the graph or the shape it is about. */
export function standsAlone(
	lesson: Pick<CourseLesson, "strand">,
	say: string,
	withPicture = false,
): boolean {
	// An opening statement may set up a problem without supplying the passage or data.
	if (
		!withPicture &&
		/^(?:read (?:the|this) (?:page|passage|excerpt)\b)|\bhow did (?:he|she|they) (?:respond|react) to (?:that|the|this) (?:challenge|problem|event)\?|\b(?:in|using|from) the same (?:table|graph|chart|experiment|diagram)\b/i.test(
			say,
		)
	)
		return false
	if ((!withPicture && ANOTHER_SCREEN.test(say)) || ABOUT_THE_TEXT.test(say)) return false
	const { tells, asks } = parts(say)
	if (tells || withPicture) return true
	if (NAMES_A_TEXT.test(say) || PEOPLE_COUNTED.test(say)) return false
	// what happened in history or in an experiment is what the lesson teaches; in a story it is only told,
	// and so it is where a math lesson says what somebody did
	if (lesson.strand === "math" && asks.some((ask) => SOMEBODY_DID.test(ask))) return false
	return (
		lesson.strand !== "literacy" ||
		!(
			ITS_PARTS.test(say) ||
			NAME.test(say) ||
			SOMEBODYS.test(say) ||
			asks.some((ask) => PAST.test(ask))
		)
	)
}

/** The author can supply a short excerpt with the question, or reserve it for the full lesson.
 * The original hints can ask the reader to turn back to a page that isn't here. */
export function standaloneScreen(screen: Screen): Screen | undefined {
	if (screen.standalone === undefined) return screen
	if (!screen.standalone) return undefined
	const { hints: _hints, ...rest } = screen
	return { ...rest, say: screen.standalone }
}
