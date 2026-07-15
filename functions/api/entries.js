/**
 * /api/entries
 *   GET → { entries: { "2026-06-04": {...}, ... } }
 *   PUT → body { date: "2026-06-04", entry: {...} }
 *
 * Binding: STACK_KV  (Settings → Bindings → KV Namespace)
 * Keys keep the original scheme so existing data is read as-is.
 */

const PREFIX = "ux2v2:entry:";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

export async function onRequestGet({ env }) {
  try {
    // page through the namespace (list caps at 1000 keys per call)
    const names = [];
    let cursor;
    do {
      const page = await env.STACK_KV.list({ prefix: PREFIX, cursor });
      page.keys.forEach((k) => names.push(k.name));
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);

    const entries = {};
    await Promise.all(
      names.map(async (name) => {
        const raw = await env.STACK_KV.get(name);
        if (!raw) return;
        try {
          entries[name.slice(PREFIX.length)] = JSON.parse(raw);
        } catch {
          /* skip unparseable record rather than fail the whole load */
        }
      })
    );

    return json({ entries });
  } catch (err) {
    return json({ error: "read failed", detail: String(err) }, 500);
  }
}

export async function onRequestPut({ request, env }) {
  try {
    const body = await request.json();
    const { date, entry } = body || {};

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) {
      return json({ error: "date must be YYYY-MM-DD" }, 400);
    }
    if (!entry || typeof entry !== "object") {
      return json({ error: "entry must be an object" }, 400);
    }

    await env.STACK_KV.put(PREFIX + date, JSON.stringify(entry));
    return json({ ok: true, date });
  } catch (err) {
    return json({ error: "write failed", detail: String(err) }, 500);
  }
}
