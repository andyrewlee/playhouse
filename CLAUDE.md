# Working in Playhouse

Read [docs/architecture.md](docs/architecture.md) before a change that crosses packages.

- `bun run check` before you say something is done. One package: `bun run --cwd packages/family test`; some app files: `cd apps/app && bun ../../tools/test-files.ts navigation`.
- The stack is Effect 4 (`effect/ui`, `effect/ai`, `effect/http-api`), StyleX, Alchemy and Cloudflare. No React, no Tailwind.
- **Components come from `packages/uicontext/src`, which is never edited or formatted.** To add or update one: `bun packages/uicontext/scripts/vendor.ts <checkout of uicontext> <items>`. Style around it from the app.
- **The course in `content/` is one for everybody.** What a family changes is `FamilyEdits` (`packages/curriculum/src/family.ts`), laid over it.
- Everything a page or tool learns about a family comes through a Worker that has checked who is asking: the `x-playhouse-*` headers are dropped at the door and set after that check. Never read them from a public request.
- Ids like `k1` and `g3` are for addresses and files. People read `LEVEL_NAMES`: Pre-K 3, Pre-K 4, Kindergarten, Grade 3.
- Kids: a first name or nickname, a level, interests and notes. Don't add birthdates, last names or photos.
- Child screens keep their class names (`.sp-*`) and sizes from `packages/ui/src/sizes.ts`; they are always light.
- StyleX for tests is compiled in Node (`packages/ui/test/stylex-cache.ts`), because Bun miscompiles its parser.
