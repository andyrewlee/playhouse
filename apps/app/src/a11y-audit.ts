/**
 * A small accessibility smoke check over rendered HTML (used by a11y.test.ts with happy-dom).
 * It catches what slips in easily: controls and pictures with no name, broken label and
 * aria references, duplicate ids, skipped heading levels, aria-label on elements that have no
 * role to carry it, positive tabindex, and a control inside another control. It is no substitute
 * for trying the app with a screen reader, but it keeps the basics from regressing.
 */

const CONTROLS =
	'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="tab"], [role="progressbar"]'

/** Elements whose aria-label is ignored by assistive tech unless they get a role. */
const GENERIC = new Set(["DIV", "SPAN", "P", "B", "I", "STRONG", "EM"])

function hidden(el: Element): boolean {
	return !!el.closest('[aria-hidden="true"], [hidden], [inert]')
}

/** The text an element contributes to a name: its text, alt and aria-labels, minus hidden parts. */
function textOf(node: Node): string {
	if (node.nodeType === 3) return node.textContent ?? ""
	if (node.nodeType !== 1) return ""
	const el = node as Element
	if (el.getAttribute("aria-hidden") === "true" || el.hasAttribute("hidden")) return ""
	const label = el.getAttribute("aria-label")
	if (label && el !== node.ownerDocument?.documentElement) return label
	if (el.tagName === "IMG") return el.getAttribute("alt") ?? ""
	return [...el.childNodes].map(textOf).join("")
}

/** A simplified accessible name: aria-labelledby, aria-label, a label, the content, then title. */
export function accessibleName(el: Element): string {
	const doc = el.ownerDocument
	const by = el.getAttribute("aria-labelledby")
	if (by) {
		const t = by
			.split(/\s+/)
			.map((id) => doc.getElementById(id)?.textContent ?? "")
			.join(" ")
			.trim()
		if (t) return t
	}
	const label = el.getAttribute("aria-label")?.trim()
	if (label) return label
	// Labelable elements take their name from a <label>; a button (like a switch or a radio drawn
	// as one) falls back to its own content when no label names it.
	if (el.matches("input, select, textarea, button")) {
		const id = el.getAttribute("id")
		const forLabel = id ? doc.querySelector(`label[for="${id}"]`) : null
		const wrap = el.closest("label")
		const t = (forLabel ? textOf(forLabel) : wrap ? textOf(wrap) : "").replace(/\s+/g, " ").trim()
		if (t) return t
	}
	if (!el.matches("input, select, textarea")) {
		const t = textOf(el).replace(/\s+/g, " ").trim()
		if (t) return t
	}
	return el.getAttribute("title")?.trim() ?? ""
}

const describe = (el: Element) => {
	const cls = el.getAttribute("class")
	return `<${el.tagName.toLowerCase()}${cls ? ` class="${cls}"` : ""}>`
}

/** Problems found under root, one line each; empty when it passes. */
export function audit(root: ParentNode & Node): string[] {
	const doc = root.ownerDocument ?? (root as Document)
	const problems: string[] = []
	const all = [...root.querySelectorAll("*")]

	for (const el of root.querySelectorAll(CONTROLS)) {
		if (hidden(el)) continue
		if (!accessibleName(el)) problems.push(`no name: ${describe(el)} ${el.outerHTML.slice(0, 120)}`)
		const outer = el.parentElement?.closest(CONTROLS)
		if (outer && !el.matches("summary") && !outer.matches('[role="progressbar"]'))
			problems.push(`control inside a control: ${describe(el)} in ${describe(outer)}`)
	}
	for (const img of root.querySelectorAll("img")) {
		if (!img.hasAttribute("alt") && !hidden(img))
			problems.push(`img with no alt: ${img.outerHTML.slice(0, 120)}`)
	}
	for (const el of root.querySelectorAll('[role="img"], svg[role="img"]')) {
		if (hidden(el)) continue
		if (!el.getAttribute("aria-label")?.trim() && !el.getAttribute("aria-labelledby"))
			problems.push(`picture with no label: ${describe(el)}`)
	}
	for (const el of all) {
		if (el.hasAttribute("aria-label") && !el.hasAttribute("role") && GENERIC.has(el.tagName))
			problems.push(
				`aria-label on ${describe(el)} with no role ("${el.getAttribute("aria-label")}")`,
			)
		const tab = el.getAttribute("tabindex")
		if (tab !== null && Number(tab) > 0) problems.push(`positive tabindex on ${describe(el)}`)
		for (const attr of ["aria-labelledby", "aria-describedby", "aria-controls"]) {
			for (const id of el.getAttribute(attr)?.split(/\s+/).filter(Boolean) ?? [])
				if (!doc.getElementById(id)) problems.push(`${attr} points to missing #${id}`)
		}
		if (el.tagName === "LABEL") {
			const f = el.getAttribute("for")
			if (f && !doc.getElementById(f)) problems.push(`label for missing #${f}`)
		}
	}
	const ids = new Map<string, number>()
	for (const el of root.querySelectorAll("[id]")) ids.set(el.id, (ids.get(el.id) ?? 0) + 1)
	for (const [id, n] of ids) if (n > 1) problems.push(`id "${id}" used ${n} times`)

	const headings = [...root.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter((h) => !hidden(h))
	let last = 0
	for (const h of headings) {
		const level = Number(h.tagName[1])
		if (last && level > last + 1)
			problems.push(
				`heading skips from h${last} to h${level}: "${h.textContent?.trim().slice(0, 60)}"`,
			)
		if (!h.textContent?.trim()) problems.push(`empty ${h.tagName.toLowerCase()}`)
		last = level
	}
	return problems
}
