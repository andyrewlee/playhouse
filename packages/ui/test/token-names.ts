/** Shared by the token tests here and the build test in apps/app. */

/** The names the app's CSS and StyleX use. */
export const TOKEN_NAMES = [
	"--background",
	"--foreground",
	"--card",
	"--primary",
	"--primary-foreground",
	"--secondary",
	"--secondary-foreground",
	"--muted",
	"--muted-foreground",
	"--border",
	"--ring",
	"--destructive",
	"--accent",
	"--accent-foreground",
	"--primary-wash",
	"--radius",
	"--radius-control",
	"--shadow-card",
	"--shadow-raised",
	...["green", "yellow", "blue", "red", "gray"].flatMap((t) => [
		`--tone-${t}-bg`,
		`--tone-${t}-ink`,
	]),
	...["red", "blue", "yellow", "green", "purple", "orange"].map((c) => `--kid-${c}`),
	"--tap",
	"--child-font",
	"--child-gap",
]

/** Custom properties set in `:root` rules, with how often each is set. */
export function rootVars(css: string): Map<string, string[]> {
	const vars = new Map<string, string[]>()
	for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
		if (!selector!.split(",").some((s) => s.trim() === ":root")) continue
		for (const [, name, value] of body!.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g))
			vars.set(name!, [...(vars.get(name!) ?? []), value!.trim()])
	}
	return vars
}
