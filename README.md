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

## Put it online

You need Bun and Node as above, a Cloudflare account, and a domain whose DNS is on Cloudflare, because people sign in with a code sent by email from that domain.

1. In the Cloudflare dashboard, open **Workers & Pages** once, so the account has its `workers.dev` address. To let any family sign in, choose the Workers Paid plan. On the free plan, Cloudflare sends email only to addresses you have verified in your account, which is enough for one family.
2. Under **Compute > Email Service > Email Sending**, choose **Onboard Domain** and pick the domain. Cloudflare adds the DNS records. If the domain had no DMARC record, the new one tells the world to refuse mail that doesn't prove it is yours: if you send email from this domain some other way, set it to `p=none` first. On the free plan, also add and verify your own address as a destination address.
3. Copy `.env.example` to `.env` and fill in two lines: `PLAYHOUSE_MAIL_FROM`, an address on that domain, and `PLAYHOUSE_DOMAIN`, the site's own name, such as `playhouse.example.com`.
4. Run `bun run deploy`. It checks the settings, builds the course, and asks you to sign in to Cloudflare the first time (**Basic Scopes** are meant to be enough; if Cloudflare refuses something, sign in again with **All Scopes**). Alchemy, the deploy tool, first puts a small Worker of its own in the account to keep its record. Then it shows what it will make for Playhouse and waits for your yes. At the end it prints the address.
5. Open the address and sign in yourself. If no code comes, the page says whether the address or the site is at fault, and the App worker's logs in the dashboard have Cloudflare's reason. A new domain can take some minutes before it sends.

**What it costs.** Nothing on the free plan, within its daily limits; Playhouse has not been tried within the free plan's 10 milliseconds of work for each request, so if pages answer "exceeded resource limits", you need the paid one. The Workers Paid plan is $5 a month for the account, with 10 million requests and 3,000 emails a month; more emails are $0.35 for each 1,000. The domain is extra. Prices as Cloudflare gave them in December 2026.

**To update it**, get the new version and run `bun run deploy` again. **To go back**, check out the version you had and deploy that. Families' data stays where it is both times.

**To take it down.** `bun run destroy` refuses, because it would delete every family's data. If that is what you want, run `PLAYHOUSE_PROTECT=off bun run deploy` and then `bun run destroy`. There is no backup to put back. Alchemy's own Worker stays in the account. To take only the site's name off, set `PLAYHOUSE_DOMAIN=none` and deploy.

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
