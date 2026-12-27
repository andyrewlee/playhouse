import { LEVEL_NAMES, type Kid } from "@playhouse/family/api"

/** Keep a shared nickname in lessons. In family controls, let a parent tell the children apart. */
export function kidLabel(
	kid: Pick<Kid, "id" | "level" | "name">,
	kids: readonly Kid[],
	showLevel = false,
): string {
	const plain = (s: string) => s.trim().normalize().toLowerCase()
	const same = kids.filter((k) => plain(k.name) === plain(kid.name))
	if (!showLevel && same.length < 2) return kid.name
	const level = same.filter((k) => k.level === kid.level)
	const index = level.findIndex((k) => k.id === kid.id)
	const order = level.length > 1 && index >= 0 ? " · " + (index + 1) + " of " + level.length : ""
	return kid.name + " · " + LEVEL_NAMES[kid.level] + order
}
