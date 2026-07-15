# Deploying The Sovereign Stack

Static site + Pages Functions on Cloudflare, deployed by `git push`. **Wrangler never touches the deploy path** — the only manual step is a one-time KV binding clicked in the dashboard.

---

## Repo layout

```
sovereign-stack/
├── index.html              # the whole app — served as the site root
├── functions/
│   └── api/
│       ├── entries.js      # → /api/entries
│       └── meta.js         # → /api/meta
├── backups/                # gitignored; exported JSON lands here
│   └── .gitkeep
├── package.json            # wrangler devDep, local dev scripts
├── .gitignore
├── LICENSE
├── README.md
├── DEPLOY.md
└── MIGRATION.md
```

**How Pages routes this.** Everything outside `functions/` is served as a static asset — `index.html` becomes `/`. Everything inside `functions/` becomes a route mirroring its path: `functions/api/entries.js` → `/api/entries`. Named exports pick the verb: `onRequestGet`, `onRequestPut`, `onRequestPost`, or `onRequest` for all. No routing config, no manifest — the file tree *is* the routing table.

**No build step.** Output directory is the repo root, build command is empty. That's what keeps this deploy honest: nothing to break in CI.

---

## Step 1 — Create the repo

```bash
cd sovereign-stack
git init
git add .
git commit -m "The Sovereign Stack v1 — Pages + KV"
git branch -M main
git remote add origin git@github.com:<you>/sovereign-stack.git
git push -u origin main
```

---

## Step 2 — Find your existing KV namespace

Your June data already lives in a namespace. Don't create a new one.

```bash
npx wrangler kv namespace list
```

Note the 32-char hex `id` of the namespace your Escape Velocity worker used. Verify it's the right one before you wire anything up:

```bash
NS=<your-namespace-id>
npx wrangler kv key list --namespace-id=$NS --remote --prefix="ux2v2:entry:" | head
```

You should see `ux2v2:entry:2026-06-...` keys. If you get an empty array, you're on the wrong namespace or missing `--remote`.

---

## Step 3 — Create the Pages project (Git integration)

Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.

- Select your `sovereign-stack` repo
- **Framework preset:** None
- **Build command:** *(leave empty)*
- **Build output directory:** `/`
- Save and Deploy

First deploy takes under a minute. It'll succeed but `/api/entries` will 500 — the binding isn't attached yet. Expected.

> Git integration can't be added to an existing Pages project after the fact. If you already made one via Direct Upload, create a fresh project connected to Git instead.

---

## Step 4 — Bind the KV namespace

**Settings → Bindings → Add → KV Namespace**

- **Variable name:** `STACK_KV` — must match exactly; `env.STACK_KV` is what the functions call
- **KV namespace:** select your existing one from Step 2

Add it for **Production** and **Preview** both, or preview deploys will 500.

**Redeploy for the binding to take effect** — bindings apply at deploy time, so an existing deployment won't pick it up. Deployments → latest → **Retry deployment**.

---

## Step 5 — Lock it down with Access

The API has no auth of its own. Anyone hitting `/api/entries` reads your diary. Put Access in front:

**Zero Trust → Access → Applications → Add a self-hosted application**

- Domain: your `*.pages.dev` (or custom domain)
- Path: leave blank to cover the whole site
- Policy: Allow → Emails → your address

Cover the whole origin, not just `/api` — the app is useless without the API anyway, and one rule is one thing to get wrong.

---

## Step 6 — Verify

1. Open the site. The chip top-left should go **Loading → Synced**.
2. Page back with **‹** to June. Your historical entries should be there.
3. Log today, reload — it persists.
4. Open on your phone. Same data. That's the whole point of Path B.

---

## From here on

```bash
git add . && git commit -m "..." && git push
```

Pages rebuilds and deploys on every push to `main`. PRs get preview deployments at their own URLs. That's the CI/CD you wanted.

---

## Troubleshooting

| Symptom | Cause |
|---|---|
| Chip says **Offline**, `/api/entries` 500s | Binding missing or misnamed. Must be exactly `STACK_KV`, and you must redeploy after adding it. |
| 500 on preview only | Binding added to Production but not Preview. |
| Loads empty, no error | Bound to a *new* namespace, not the one holding your data. Recheck the id from Step 2. |
| Entries load but no gold "kept" dots | Records have no `outcome` field, or an unexpected value. Valid: `done`, `partial`, `slipped`. |
| `/api/entries` returns HTML | `functions/` isn't at the repo root, or output dir isn't `/`. |
| Works locally, empty in prod | `npm run dev` uses a *local* KV simulation. Use `npm run dev:remote` to hit the real namespace. |
| Access prompts on every request | Expected on first load per session; the cookie should persist after. |

**Reading logs:** Deployments → the deployment → **Functions** tab → real-time logs. Your `{error, detail}` responses surface there.

---

## Things worth knowing

- **KV is eventually consistent.** A write can take a beat to propagate globally. Single-user, single-write-per-day — you'll never notice. Don't build anything that assumes read-after-write.
- **Last write wins.** Log on your phone and laptop in the same minute and one silently clobbers the other. Fine for one person; a real problem if this ever gets a second user.
- **Free tier:** 100k reads/day, 1k writes/day. You'll use maybe a dozen writes and a few hundred reads. Not a constraint.
- **`GET /api/entries` reads every key each load.** At a year of daily entries that's ~365 KV reads per page load — still inside free tier, but if it gets slow, roll each month into a single `ux2v2:month:2026-06` key. Not before it's an actual problem.
