import { strict as effectStrict } from "@effect/tsgo/oxlint-presets"
import { defineConfig } from "oxlint"

/**
 * Lint rules, modelled on checkfu's: oxlint's correctness rules plus the Effect strict preset,
 * run through `effect-tsgo oxlint` so the effecttsgo/* rules are available.
 */
export default defineConfig({
	extends: [effectStrict],
	plugins: ["typescript", "unicorn", "import", "promise"],
	ignorePatterns: [
		".turbo",
		"node_modules",
		"content/**",
		"docs/**",
		"out/**",
		"**/dist/**",
		"**/dist-single/**",
		"**/generated/**",
		"**/routeTree.gen.ts",
		// Copied unchanged from checkfu/uicontext (scripts/vendor.ts); our changes live in app/.
		"packages/uicontext/src/**",
	],
	rules: {
		"effecttsgo/crypto-random-uuid-in-effect": "error",
		"effecttsgo/effect-try-without-catch": "error",
		"effecttsgo/experimental-api-usage": "off",
		"effecttsgo/global-console-in-effect": "error",
		"effecttsgo/global-date-in-effect": "error",
		"effecttsgo/global-fetch-in-effect": "error",
		"effecttsgo/global-random-in-effect": "error",
		"effecttsgo/global-timers-in-effect": "error",
		"effecttsgo/process-env-in-effect": "error",
		"effecttsgo/promise-all-in-effect": "error",
		"effecttsgo/unstable-api-usage": "off",
		"@typescript-eslint/ban-ts-comment": [
			"error",
			{ "ts-expect-error": true, "ts-ignore": true, "ts-nocheck": true, "ts-check": false },
		],
		"import/no-cycle": "error",
		"import/no-duplicates": "error",
		"no-proto": "error",
		"no-sequences": "error",
		"promise/no-new-statics": "error",
		"promise/valid-params": "error",
	},
	overrides: [
		{
			// Tests reach into the DOM's prototypes, await bun's expect().rejects (a promise at run
			// time, typed as void) and run the service worker's source on purpose.
			files: ["**/*.test.ts", "**/*.test.tsx"],
			rules: {
				"typescript/await-thenable": "off",
				"typescript/no-implied-eval": "off",
				"typescript/unbound-method": "off",
			},
		},
	],
})
