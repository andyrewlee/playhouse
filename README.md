# Playhouse

A complete, free homeschool from age 3 to the end of Grade 8, for a parent who has never taught. Math and English follow the Common Core; science and history follow the NGSS and the C3 Framework. Parents connect the agent they already use, such as Claude Code, and it changes any of it to fit their kid: other pictures, a harder version, their favourite subject.

- **11 levels, 1,542 lessons.** Every lesson has steps with the words to say, screens to play, a worksheet to print and checks.
- **It teaches the parent too.** Every unit opens with "Learn it yourself first", and How to teach starts from nothing.
- **It runs the year.** Today has the day in order, School records keeps days and hours to print, and Compare with public school uses real questions from the national test. [What it is built on, and what hasn't been tested](docs/homeschool-plan.md).
- **Games that get kids moving.** Every lesson with questions on screen also plays as ten moving games: pop, slice, catch, fly, jump, march. Touch, keys or the camera. An agent can put together new ones from the same blocks, starring the family's own pictures.
- **One version per kid.** An agent's changes are laid over the course for that kid only. The course never changes, every change is listed with who made it, and any of it can be put back.
- **Works without an account.** Signed out, the whole library is open and progress stays in the browser. Signing in adds kids, sync between devices, and agents.

## Run it

You need [Bun](https://bun.sh) 1.4 and Node 24.

```sh
bun install
bun run dev        # http://localhost:1360, signed in as a local parent
```

`dev` builds the course, then runs all three Workers on your computer. Nothing is deployed and no Cloudflare login is needed. If another project has that port, start it with `PLAYHOUSE_PORT=1460 bun run dev`.

Connect Claude Code to it:

```sh
claude mcp add --transport http playhouse http://localhost:1360/mcp
```

Then run `/mcp` in Claude Code to sign in. Add a kid on the Kids page first, and ask for something: "Make Mia's next math lesson about dinosaurs."

## Check it

```sh
bun run check                 # format, lint, types, every test
bun tools/check-agent.ts      # with `dev` running: signs an agent in, changes a lesson, undoes it
```

## Deploy it

```sh
cp .env.example .env          # the domain, and the address sign-in codes come from
bun run deploy
```

People sign in with a code sent by email, so a deployment needs `PLAYHOUSE_MAIL_FROM` on a domain set up for Cloudflare's email sending. Without it the library works and nobody can sign in.

## Where things are

| Folder | What |
| --- | --- |
| `apps/app` | The app (Effect UI) and the one public Worker: pages, sign-in, `/api` |
| `apps/door` | Agents: the MCP server's address and its OAuth |
| `apps/server` | The families, each in its own Durable Object |
| `packages/family` | What a family can do: the API, the agent's tools, how a change is checked and stored |
| `packages/uicontext` | Components copied from [uicontext](https://github.com/checkfu/uicontext), unchanged |
| `packages/ui` | Tokens for the child's screens, fonts, the theme |
| `packages/curriculum`, `packages/content`, `content` | The course's model, its build, and its source |
| `packages/printables`, `packages/art` | PDFs, and every picture |

[docs/architecture.md](docs/architecture.md) says how they fit together and where each kind of change goes.
