/**
 * /api/meta
 *   GET → { meta: { project: "..." } }
 *   PUT → body { project: "..." }
 */

const KEY = "ux2v2:meta";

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
    const raw = await env.STACK_KV.get(KEY);
    let meta = { project: "" };
    if (raw) {
      try {
        meta = JSON.parse(raw);
      } catch {
        /* fall back to default */
      }
    }
    return json({ meta });
  } catch (err) {
    return json({ error: "read failed", detail: String(err) }, 500);
  }
}

export async function onRequestPut({ request, env }) {
  try {
    const body = await request.json();
    const meta = { project: String(body?.project ?? "").slice(0, 200) };
    await env.STACK_KV.put(KEY, JSON.stringify(meta));
    return json({ ok: true, meta });
  } catch (err) {
    return json({ error: "write failed", detail: String(err) }, 500);
  }
}
