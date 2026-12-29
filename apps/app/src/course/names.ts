/**
 * The course's own prose points at lessons, units and cards by id ("Revisit g3-m01-l01"), which is right for
 * files and for an agent's tools and means nothing to a parent. Before a page draws that prose it turns each
 * id into a link with the lesson's name, and each card's id into plain words.
 *
 * A name already beside its id is linked and the id dropped: "Rhyme Time (k2-u01-l01)", "g6-m01-l01 What a
 * ratio is". Links to files in the content folders, which the app does not serve, become a link to the lesson
 * or plain words.
 */
import { itemNumber } from "../parent/checkDays"
import { checkAnchor } from "../parent/checkPractice"
import { courseLesson, courseUnit } from "./data"

const LESSON = String.raw`(?:k[12]-u\d\d-[a-z]\d{1,2}|(?:k3|g\d)-[a-z]\d\d-l\d\d)`
const UNIT = String.raw`(?:k[12]-u\d\d|(?:k3|g\d)-[a-z]\d\d)`

const ANY = /\b[kg]\d-[a-z]/
const FILE_LINK = /\[([^\]]+)\]\((?!https?:|mailto:|#|\/)([^)\s]+)\)/g
const CELL = new RegExp(String.raw`^\s*\`?(${LESSON})\`?\s*$`)
const ID = new RegExp(
	String.raw`(\s*\()?(?<![\w/#-])\`?(${LESSON}|${UNIT})(-check)?\`?(?![\w/]|-\w|\.\w)(\))?`,
	"g",
)
const CHECK_ITEM = /(?<![\w/#-])`?((k2-u\d\d)-[cm]\d+)`?(?![\w/-]|\.\w)/g
const CARD = /\s*\(`?k3-pr-[a-z0-9-]+`?\)|`?(?<![\w/-])k3-pr-([a-z0-9-]+)`?(?![\w/]|\.\w)/g
/** "g7-h02-l03 and l04" names the second one only by its number. */
const SHORT = /\b((?:k3|g\d)-[a-z]\d\d|k[12]-u\d\d)-(l\d\d)((?:(?:,| and|, and) l\d\d)+)/g
/** A game's or a check's own id, in front of its name or on a line of its own. */
const LABEL =
	/^\s*`?[kg]\d-(?:(?:fri|ready|exit)-\d+|u\d\d-[cm]\d+)`?: |\*\*Id:\*\* `[^`]+`(?: · )?/g
const GAME = /\s*\(`?k[1-3]-(?:fri|act)-[a-z0-9-]+`?\)/g

const titleOf = (id: string): string | undefined => courseLesson(id)?.title ?? courseUnit(id)?.title

const link = (text: string, id: string): string =>
	`[${text.replace(/[[\]]/g, "")}](#/${courseLesson(id) ? "lesson" : "unit"}/${id})`

/** "number-cards-0-20" is "number cards 0 to 20". */
const cardName = (id: string): string => id.replace(/(\d+)-(\d+)/g, "$1 to $2").replaceAll("-", " ")

/** Course prose with names in place of ids. Safe to run on any text. */
export function named(text: string): string {
	if (!ANY.test(text) && !text.includes("](")) return text
	const cell = CELL.exec(text)
	if (cell && titleOf(cell[1]!)) return link("Open", cell[1]!)
	const files = text
		.replace(
			SHORT,
			(_, unit: string, first: string, rest: string) =>
				`${unit}-${first}${rest.replace(/ l/g, ` ${unit}-l`)}`,
		)
		.replace(LABEL, "")
		.replace(FILE_LINK, (_, label: string, href: string) => {
			const id = new RegExp(LESSON).exec(href)?.[0]
			return id && titleOf(id) ? link(label, id) : label
		})
	let out = ""
	let last = 0
	for (const m of files.matchAll(ID)) {
		const [whole, open, id, check, close] = m
		const title = titleOf(id!)
		if (!title || m.index < last) continue
		let before = files.slice(last, m.index)
		let after = m.index + whole.length
		const name = check ? `${title}: unit check` : title
		if (open && close) {
			// "Rhyme Time (k2-u01-l01)": the name is just before, perhaps in bold.
			const mark = /[*_"”]*$/.exec(before)![0]
			const bare = before.slice(0, before.length - mark.length)
			if (bare.endsWith(`](#/lesson/${id})`)) {
				out += before
				last = after
				continue
			}
			// "Tricky Twins" stands for "Tricky Twins: b d p q".
			const short = title.split(/[:;] /)[0]!
			const known = [title, short].find((t) => bare.toLowerCase().endsWith(t.toLowerCase()))
			if (known) {
				const said = bare.slice(-known.length)
				out += bare.slice(0, -known.length) + link(said, id!) + mark
				last = after
				continue
			}
			out += `${before}${open}${link(name, id!)})`
			last = after
			continue
		}
		before += open ?? ""
		// "g6-m01-l01 What a ratio is": the name is just after.
		const next = files.slice(after)
		const gap = /^[*_]*(?:: | )/.exec(next)?.[0] ?? ""
		if (!check && gap && next.slice(gap.length).toLowerCase().startsWith(title.toLowerCase()))
			after += gap.length + title.length
		// "**g3-m01-l01** Equal groups": the bold closes after the name.
		const bold = after > m.index + whole.length ? gap.replace(/[: ]/g, "") : ""
		out += `${before}${link(name, id!)}${bold}${close ?? ""}`
		last = after
	}
	out += files.slice(last)
	return out
		.replace(CHECK_ITEM, (whole, id: string, unitId: string) => {
			const unit = courseUnit(unitId)
			const number = itemNumber(id)
			if (!unit || !number) return whole
			const item = unit.checks.find((i) => i.id === id)
			return item
				? `[${number}](#/check/${unit.level}/${unit.number}?at=${checkAnchor(item)})`
				: number
		})
		.replace(CARD, (_, id: string | undefined) => (id ? cardName(id) : ""))
		.replace(GAME, "")
}
