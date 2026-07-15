# The Sovereign Stack

> own every layer

A daily follow-through tracker. Commit to one concrete move each day; resolve it the next morning as **Done / Partly / Slipped**. The metric isn't "did I journal" — it's *did I do the thing I said I'd do*.

Built to open on a phone first thing: the **thread** card surfaces yesterday's win, blocker, and committed move, so you re-enter the project before touching a laptop.

## Stack

- Vanilla HTML/CSS/JS — no framework, no build step
- Cloudflare Pages (static hosting) + Pages Functions (`/api`)
- Workers KV for storage — synced across every device
- Cloudflare Access / ZeroTrust for auth
- Deploys on `git push`. Wrangler is a local-dev and data tool only, never in the deploy path.

## Layout

```
sovereign-stack/
├── index.html              # the entire app
├── functions/api/
│   ├── entries.js          # GET all entries, PUT one entry
│   └── meta.js             # GET/PUT project name
├── backups/                # gitignored, for exported JSON
├── package.json            # wrangler devDep + local dev scripts
├── DEPLOY.md               # setup and deployment
├── MIGRATION.md            # historical data export/import
└── README.md
```

## Data model

One KV key per day, values are JSON:

```
ux2v2:entry:2026-06-04
{"win":"Built a spike","blocker":"Making the logs","next":"Add a compounding item",
 "energy":4,"outcome":"slipped","savedAt":"01:36 PM"}
```

| Field | Meaning |
|---|---|
| `win` | what moved forward |
| `blocker` | what's in the way |
| `next` | the one commitment for tomorrow |
| `energy` | 1–5, drives the strip colour |
| `outcome` | `done` \| `partial` \| `slipped` \| `null` — resolution of *that day's* `next` |
| `savedAt` | display timestamp |

Plus `ux2v2:meta` → `{"project":"..."}`.

Follow-through % = weighted resolved commitments (`done`=1, `partial`=0.5, `slipped`=0) ÷ resolved count, scoped to the viewed month.

## API

| Method | Route | Body | Returns |
|---|---|---|---|
| GET | `/api/entries` | — | `{entries:{"YYYY-MM-DD":{...}}}` |
| PUT | `/api/entries` | `{date,entry}` | `{ok:true,date}` |
| GET | `/api/meta` | — | `{meta:{project}}` |
| PUT | `/api/meta` | `{project}` | `{ok:true,meta}` |

## Local dev

```bash
npm install
npm run dev          # local KV simulation, starts empty
npm run dev:remote   # reads/writes the real namespace — careful
```

## Docs

- **[DEPLOY.md](./DEPLOY.md)** — first-time setup, binding, CI/CD, troubleshooting
- **[MIGRATION.md](./MIGRATION.md)** — backups, restores, key renames, moving data
