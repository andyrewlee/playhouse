/** The colours a picture can use. */
export type Paint =
	| "red"
	| "blue"
	| "yellow"
	| "green"
	| "orange"
	| "purple"
	| "pink"
	| "brown"
	| "black"
	| "white"
	| "ink"
	| "sky"
	| "tan"
	| "gray"
	| "darkpink"
	| "lightgreen"
	| "none"

export const PALETTE: Record<Exclude<Paint, "none">, string> = {
	red: "#E63946",
	blue: "#2E86DE",
	yellow: "#FFC93C",
	green: "#43AA5B",
	orange: "#F7882F",
	purple: "#8E5CC5",
	pink: "#F7A8C4",
	brown: "#9C6B3F",
	black: "#222222",
	white: "#FFFFFF",
	ink: "#222222",
	sky: "#A9D6F5",
	tan: "#E8C39E",
	gray: "#9E9E9E",
	darkpink: "#E77FA3",
	lightgreen: "#B7E4C7",
}
