// Cloudflare Worker — shared-board store for Manifold.
//
// Deploy this once, bind a KV namespace named BOARD, and (optionally) set a
// SECRET so the app.html Settings > Shared board panel can point at it. The
// map/routing credentials live in a *separate* worker (see SETUP.md) — this
// one only stores and returns whatever JSON blob app.html PUTs to it.
export default {
  async fetch(req, env) {
    const cors = { "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,PUT,OPTIONS",
      "Access-Control-Allow-Headers": "content-type,x-board-key" };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    const key = new URL(req.url).pathname.slice(1) || "default";
    if (env.SECRET && req.headers.get("x-board-key") !== env.SECRET)
      return new Response("nope", { status: 403, headers: cors });
    if (req.method === "PUT") {
      await env.BOARD.put(key, await req.text());
      return new Response("ok", { headers: cors });
    }
    const v = await env.BOARD.get(key);
    return new Response(v || "null",
      { headers: { ...cors, "content-type": "application/json" } });
  }
}
