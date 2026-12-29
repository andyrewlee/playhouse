/** Match the destination supplied by the route, including a specific week or lesson. */
export function backLabel(path: string) {
	if (path === "") return "Back to Today"
	switch (path.split("/", 1)[0]) {
		case "child":
			return "Back to my activities"
		case "child-games":
			return "Back to my games"
		case "games":
			return "Back to games"
		case "practice":
			return "Back to practice games"
		case "free":
			return "Back to free play"
		case "unit":
			return "Back to the unit"
		case "lesson":
			return "Back to the lesson page"
		default:
			return "Back"
	}
}
