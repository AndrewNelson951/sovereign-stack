# Historical Data — Export & Import

## Read this first: you probably don't need to migrate anything

This app reads the **same KV namespace** and the **same key scheme** (`ux2v2:entry:YYYY-MM-DD`) the Escape Velocity worker wrote. Your record schema already matches the app's field-for-field:

```json
{"win":"Built a spike","blocker":"Making the logs","next":"Add a compounding item",
 "energy":4,"outcome":"slipped","savedAt":"01:36 PM"}
```

`win`, `blocker`, `next`, `energy`, `outcome`, `savedAt` — all read as-is. `outcome` is already in resolved form (`done`/`partial`/`slipped`), not the older `moved` boolean.

**So: bind the existing namespace (DEPLOY.md Step 4) and your history is simply there.** No export, no transform, no import. Page back with **‹** to June and check.

The rest of this document is for backups, restores, and the edge cases.

---

## Prerequisites

```bash
npx wrangler login          # or: export CLOUDFLARE_API_TOKEN=<token with KV Storage: Read/Write>
npx wrangler whoami         # confirm

NS=<your-namespace-id>      # from: npx wrangler kv namespace list
PREFIX="ux2v2:entry:"
```

Two rules that cause most of the pain:

- **`--remote` is mandatory.** Without it wrangler reads a *local* KV simulation and returns nothing. Empty result ≠ lost data.
- **Wrangler ≥ 3.60** uses `kv key` (space). Older is `kv:key` (colon). Colon form still works but is deprecated.

---

## A. Back up (do this before anything destructive)

### Option 1 — from the app

Click **Export**. Downloads `sovereign-stack-YYYY-MM-DD.json`. Park it in `backups/` (gitignored — your diary shouldn't be in git).

Easiest path, and it round-trips with **Import**. Use this one.

### Option 2 — straight from KV

There's no bulk *get*, so list then loop:

```bash
npx wrangler kv key list --namespace-id=$NS --remote --prefix="$PREFIX" > backups/keys.json
jq length backups/keys.json      # sanity: roughly your logged-day count

jq -r '.[].name' backups/keys.json | while read -r k; do
  d="${k#$PREFIX}"
  v=$(npx wrangler kv key get "$k" --namespace-id=$NS --remote)
  jq -n --arg d "$d" --argjson v "$v" '{($d): $v}'
done | jq -s 'add | {app:"sovereign-stack", version:1, entries:.}' \
  > backups/svs-backup-$(date +%F).json
```

Slow — `npx` boots Node per key. `npm i -g wrangler` and drop the `npx` if it drags.

**Verify before trusting:**

```bash
B=backups/svs-backup-$(date +%F).json
jq '.entries | length' $B                              # day count
jq -r '.entries | keys | .[0], .[-1]' $B               # date range
jq '[.entries[] | select(.outcome)] | length' $B       # resolved commitments
```

That third one matters most — `outcome` drives follow-through and the gold markers. If it's 0 and shouldn't be, stop and diagnose.

---

## B. Restore

### Option 1 — the app

**Import** → pick the JSON. Merges by date key, incoming wins on conflict, PUTs each through the API into KV.

Accepts `{"entries": {"YYYY-MM-DD": {...}}}`. Anything not matching `YYYY-MM-DD` is silently skipped — that's the guard that catches prefixed keys.

### Option 2 — bulk put

For large restores, reshape to KV's bulk format and push in one call:

```bash
jq '[.entries | to_entries[] | {key: ("ux2v2:entry:" + .key), value: (.value|tostring)}]' \
  backups/svs-backup-2026-07-15.json > backups/bulk.json

npx wrangler kv bulk put --namespace-id=$NS --remote backups/bulk.json
```

Note `value` must be a **string**, hence `tostring`. Bulk put caps at 10,000 pairs.

---

## C. Edge cases

### Keys have a different prefix

The app's importer only accepts bare `YYYY-MM-DD`. Strip whatever prefix during extraction:

```bash
d="${k#$PREFIX}"        # ux2v2:entry:2026-06-04 → 2026-06-04
```

To change the prefix the *app* uses, edit `PREFIX` in `functions/api/entries.js` — but then old keys stop resolving, so copy them across first.

### Records use `moved: true/false` instead of `outcome`

Older schema. Map it:

```bash
jq '.entries |= with_entries(.value |= (
  if has("moved") and (has("outcome")|not)
  then . + {outcome: (if .moved then "done" else "slipped" end)}
  else . end))' backups/in.json > backups/out.json
```

Your current records don't need this — checked against your `2026-06-04` sample.

### Moving to a fresh namespace

```bash
# 1. back up from old  (Option A2)
# 2. create new
npx wrangler kv namespace create STACK_KV
# 3. rebind in dashboard → redeploy
# 4. restore  (Option B2, with the new NS)
# 5. verify in the UI before deleting the old namespace
```

### Pulling `meta`

```bash
npx wrangler kv key get "ux2v2:meta" --namespace-id=$NS --remote
```

One value. Paste the project name into the app's project field rather than scripting it.

---

## D. Decommissioning the old Escape Velocity worker

Order matters:

1. **Confirm the new app reads your history** — page back to June in the UI. This is the real check, not a JSON diff.
2. **Take one backup** (Option A1) and keep it off-machine.
3. **Delete the Worker.** Safe — the KV namespace is a separate resource and survives it.
4. **Delete the ZeroTrust app/token** for the old worker route.
5. **Do not delete the namespace.** The new app is reading it.

The only irreversible action here is deleting a namespace. Deleting a Worker isn't; deleting a namespace breaks every Worker bound to it — which would now include this app.

---

## Quick reference

| Task | Command |
|---|---|
| List namespaces | `npx wrangler kv namespace list` |
| List entry keys | `npx wrangler kv key list --namespace-id=$NS --remote --prefix="ux2v2:entry:"` |
| Read one day | `npx wrangler kv key get "ux2v2:entry:2026-06-04" --namespace-id=$NS --remote` |
| Write one day | `npx wrangler kv key put "ux2v2:entry:2026-06-04" '{"win":"..."}' --namespace-id=$NS --remote` |
| Bulk restore | `npx wrangler kv bulk put --namespace-id=$NS --remote backups/bulk.json` |
| Count backup days | `jq '.entries \| length' backups/file.json` |
