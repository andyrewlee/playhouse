/**
 * Vite plugin: start downloading the family's levels while the app's own script is still loading.
 *
 * Each level's part of the course is its own file, loaded when a page needs that level
 * (src/course/parts.ts). Without help, a page waits for the app's script, then asks for the level.
 * This adds a small script of its own (a file, since the page's policy allows no inline code but the
 * theme's) at the top of index.html that reads, from this browser's own storage,
 * the child's current level and the levels of the lessons the child has tried (the levels the first
 * page will ask for, see `levelsForPage`), and adds a `modulepreload` link for each, so they download
 * side by side with the app. It reads nothing else, sends nothing anywhere, and fetches only the
 * app's own files. On a first visit (nothing stored yet) it does nothing. vite.config.ts leaves it out
 * of the single-file build, which has every level inside it.
 */
import { createHash } from "node:crypto"
import type { Plugin } from "vite"
import { levelFiles } from "./plugin.ts"

/** The app's storage keys (src/engine/settings.ts and src/engine/mastery.ts; a test checks they match). */
export const SETTINGS_KEY = "playhouse-settings-v1"
export const ATTEMPTS_KEY = "playhouse-attempts-v1"

/**
 * The script, for the given level files (level id to path). Every lesson id starts with its level's
 * id and a dash (k1-u01-l1, g2-m03-l04), which is how a tried lesson names its level here.
 */
export function preloadScript(files: Record<string, string>): string {
	return `(function () {
  try {
    var files = ${JSON.stringify(files)};
    var levels = {};
    var settings = JSON.parse(localStorage.getItem(${JSON.stringify(SETTINGS_KEY)}) || "null");
    if (!settings) return;
    if (settings.current && settings.current.level) levels[settings.current.level] = true;
    try {
      var attempts = JSON.parse(localStorage.getItem(${JSON.stringify(ATTEMPTS_KEY)}) || "[]");
      for (var i = 0; i < attempts.length; i++) {
        var m = /^([a-z]+[0-9]+)-/.exec(String(attempts[i] && attempts[i].skill_id));
        if (m) levels[m[1]] = true;
      }
    } catch (e) {
      // A log this script can't read still leaves the current level.
    }
    for (var level in levels) {
      if (!Object.prototype.hasOwnProperty.call(files, level)) continue;
      var link = document.createElement("link");
      link.rel = "modulepreload";
      link.href = "./" + files[level];
      document.head.appendChild(link);
    }
  } catch (e) {
    // Only a head start: the app loads its levels the same way without it.
  }
})();`
}

/** Its file, named by what it says, like the other built files. */
const earlyFile = (source: string) =>
	`assets/early-${createHash("sha256").update(source).digest("hex").slice(0, 8)}.js`

export function levelPreload(): Plugin {
	return {
		name: "playhouse-level-preload",
		apply: "build",
		transformIndexHtml: {
			order: "post",
			handler(_html, ctx) {
				const files = levelFiles(Object.keys(ctx.bundle ?? {}))
				if (Object.keys(files).length === 0) return []
				const src = `./${earlyFile(preloadScript(files))}`
				return [{ tag: "script", attrs: { src, async: true }, injectTo: "head" }]
			},
		},
		generateBundle(_options, bundle) {
			const files = levelFiles(Object.keys(bundle))
			if (Object.keys(files).length === 0) return
			const source = preloadScript(files)
			this.emitFile({ type: "asset", fileName: earlyFile(source), source })
		},
	}
}
