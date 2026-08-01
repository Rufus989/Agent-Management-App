# Manifold — setup

Standalone dispatch/routing tool. `app.html` is the whole app — open it in a browser
and it runs, no build step. Everything below is optional and only improves it:
real drive times instead of straight-line estimates, and a board multiple
dispatchers can share.

## Files

- `app.html` — the app.
- `worker.js` — Cloudflare Worker that stores/returns the shared board JSON.
- `routing-worker.js` — you write this one (steps below) — holds your map
  provider's API key and proxies geocode/matrix/directions calls so the key
  never reaches the browser.

## 1. Routing service (optional but recommended)

Without this, `app.html` falls back to Nominatim for address lookup (free, no
key, 1 req/sec) and straight-line estimates for drive times — clearly labeled
in the UI. The app is fully usable this way for a demo or a very small shop.

To get real road-network drive times and turn-by-turn traffic:

1. Get an API key from a routing provider that offers geocoding, a distance
   matrix, and directions (e.g. OpenRouteService, Mapbox, Google Routes).
2. Deploy a small Cloudflare Worker (or any serverless function) that holds
   that key as a secret and exposes three POST endpoints your worker proxies
   to the provider:
   - `/geocode` — `{ q }` → `{ lat, lng, label }`
   - `/matrix` — `{ coords, sources, destinations }` → `{ durations }` (seconds)
   - `/directions` — `{ coords }` → `{ routes: [{ geometry, legs }] }` (ORS/OSRM shape)
3. Add rate limiting: an origin allowlist, a per-IP daily cap, and a global
   daily cap. `app.html` also self-caps at 400 calls/device/day, but that's a
   backstop, not a substitute for server-side limits.
4. In the app, open the menu → Settings → Routing service, and paste the
   worker's URL. It's saved in the browser and nobody has to enter it again
   on that device — for a shop rollout, hardcode it into `DEFAULT_SERVER` near
   the top of the `<script>` in `app.html` before handing the file out, and
   the Settings field disappears from view.

**Users must never be asked for an API key.** The key belongs on your worker,
never in `app.html` or in anyone's browser storage.

## 2. Shared board (optional)

Lets every dispatcher who opens `app.html` see the same board, and lets techs
use their read-only link (see below). Without this, the board is local to one
browser — fine for a single dispatcher.

1. `wrangler kv namespace create BOARD`
2. `wrangler deploy worker.js` with that namespace bound as `BOARD`, and
   (recommended) a `SECRET` variable set — anyone with the sync URL and secret
   can read and overwrite that board.
3. In the app, Settings → Shared board → Sync URL: your worker URL plus a path
   segment naming the board, e.g. `https://your-worker.workers.dev/monday`.
   Add the same value to Shared secret if you set one, and check "Keep in
   sync."

## 3. Tech links

Once a Sync URL is set, every truck column on the Board shows a **Tech link**
button. It copies a URL like:

```
https://.../app.html?role=tech&board=<sync-url>&truck=<truck-id>&key=<secret>
```

Opening that URL skips the dispatcher UI entirely and shows only that truck's
stops, read-only, polling the shared board every ~60 seconds. The only write
it makes is "Mark done."

**This is not access control.** Anyone who has the link can see that truck's
full schedule, including customer names and addresses, for as long as the
link is valid — there's no login and no expiry. Treat it like a phone number:
fine to hand to your own tech, not something to publish. Real per-user
accounts, roles, and revocable access require a backend (login + database +
sessions), which is a separate, larger piece of work than this file covers.

## Backup

The board also lives in the browser's local storage. Settings → Backup saves
a JSON file and can restore from one — do this at the end of a busy day, or
before clearing site data / switching devices.
