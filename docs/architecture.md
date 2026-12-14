# How HA WebSocket Stripper works

Architecture and the decisions behind it. The options are in `websocket-stripper/DOCS.md`; installing and running it are in `README.md`.

## Why it exists

On a large instance, Lovelace dashboards load slowly because at startup the frontend pulls **every** entity over the websocket (`get_states` and a full `subscribe_entities`), plus the entity, device and area registries, on top of the frontend bundles and every HACS custom-card module. A wall-panel or kiosk dashboard that shows a handful of entities doesn't need that firehose. This project makes those dashboards load fast **without changing how they look**: it serves the *real* HA frontend through a reverse proxy that trims the entity websocket to the entities each dashboard uses.

### Why this approach (settled; don't re-litigate)

- A lighter path came first: a long-poll backend and a hand-written renderer that redrew the cards, approximately, in plain HTML. It loaded fast, but the goal is pixel-perfect fidelity, and re-implementing Mushroom, button-card and the rest is a losing battle. It was abandoned for this: run HA's real frontend, and strip only the websocket.
- Reusing only the card-rendering JS isn't viable: HA's core cards live inside the compiled frontend bundle and can't be loaded on their own.

## Mechanism

HTTP: everything proxies straight to HA (frontend bundles, `/auth/*`, registries, `lovelace/config`, `/hacsfiles/*`, the camera proxy, ...). Only a redirect changes. The proxy library's `autoRewrite` is off: it fixes a redirect's host but not its scheme, which behind an HTTPS terminator sent the browser from `https://` to `http://` and back forever. A `proxyRes` handler (`rewriteLocation`) points a redirect at HA's own address, and the auth flow's `redirect_uri` and `hass_url`, back at the origin the browser used, taking the scheme and host from the first `X-Forwarded-Proto` and `X-Forwarded-Host` entry. Relative redirects resolve against the URL the browser asked for. A redirect with nothing to point back comes back exactly as Home Assistant sent it: a path-relative or query-only one keeps its target, and a third-party one, protocol-relative included, or a custom-scheme `redirect_uri` (the companion app's `homeassistant://auth-callback`) is left alone.

WebSocket (`/api/websocket`): the proxy terminates the browser's socket, opens its own socket to HA, and relays both ways, changing only:
- `subscribe_entities` with no filter: it injects `entity_ids = <allowlist>`, so HA streams only those entities (trimmed at the source);
- the `get_states` **result**: filtered to the allowlist;
- events on a `subscribe_events` subscription that delivers `state_changed` (no `event_type`, `"*"`, which is Home Assistant's default and the same subscription, or `state_changed`): a `state_changed` event for an entity outside the allowlist is dropped. Without this, a client on that older path got every state change on the instance. Other events on a catch-all subscription, such as `automation_triggered`, pass even when they name an entity outside it: the allowlist governs states.

The allowlist is the connection's own: its scope with per-connection scoping on, the union otherwise. `get_states`, a `subscribe_entities` with no filter and a `state_changed` subscription all wait until the scope is known. Home Assistant batches messages into a JSON array once the frontend asks it to coalesce (`supported_features`), and each element of such a frame is filtered like a single message.

Everything else (the auth handshake, registry calls, config, events) passes through, so the real frontend renders the real cards. The browser sends its own user token in the ws auth; the proxy relays it untouched. With per-connection scoping on, the proxy also uses that token once, on a short-lived socket of its own, to ask `auth/current_user` who the connection belongs to (`websocket-stripper/DOCS.md`, "Per-connection scoping").

**Only `/api/websocket` is intercepted.** Every other websocket upgrade is proxied straight through to HA, notably `/api/webrtc/ws` (go2rtc / WebRTC and MSE camera-stream signalling) and Assist-pipeline sockets. The original code `socket.destroy()`ed every other upgrade, which broke camera streams with ws close code 1006; the upgrade handler now forwards them through `proxy.ws()`.

**An empty allowlist is never forwarded.** HA reads `set(msg["entity_ids"]) or None`, so an empty `entity_ids` means *no filter*: the whole firehose. Until a first allowlist lands, `/api/websocket` is refused, and every fallback (scoping included) lands on the union, never on an empty set.

## Allowlist computation

The union, across all configured dashboards, of:
1. `extractEntities()` (`lovelace_extract.mjs`): it walks the card tree for entities in the standard keys (`entity`, `entities`, `entity_id`, `camera_image`, ...) across **all views**, and expands `auto-entities` filter cards against live states and the registries. A card configured with a device rather than entities resolves that device's entities itself, in the browser, so any value on a card that is a registered device id, under any key, adds the device's enabled entities;
2. every **real** entity id that appears anywhere in the dashboard config's text, which catches ids inside `button-card`, `mushroom-template` and `decluttering-card` templates that a structural walk can't parse.

Each dashboard's set first gains its **group members** (`expandGroupMembers`, transitive through `attributes.entity_id`, members with a state only). Then `+ always_forward`, then `- never_forward` (`applyOverrides` in `ha_ws_trim_proxy.mjs`), so never wins, over group members too. A group named only in `always_forward` comes without its members. Over-inclusion is harmless (still tiny next to the instance); under-inclusion makes a card show "unavailable".

### auto-entities filter resolution (`condTests` / `toMatcher`)

`toMatcher()` is a deliberate port of auto-entities' own `src/match.ts`; keep it that way rather than inventing semantics. A `/regex/` is used **unanchored** (the author supplies `^`/`$`); a `*` glob is anchored; anything else is exact equality; a regex is OR'd with exact match. It applies to **every** filter key, as upstream does (upstream issue 10). The rest of `match.ts` is ported too, in its own order and with its quirks kept, since each errs toward including: the comparisons (`<=`, `>=`, `==`, `!=`, `<`, `>`, `!`, `=`, numeric through `parseFloat`), `$$` (match a list or object value as JSON) and `… m|h|d ago` (a timestamp's age). A written `/regex/` that the static check flags (a quantified group holding a quantifier or an alternation) runs under a 50 ms `node:vm` deadline per value, memoised; one that hits the deadline is switched off until the process restarts, so a pathological pattern can't stall the event loop that relays every panel. An auto-entities entry that isn't an object (the visual editor's empty `-`) is skipped rather than thrown on and, like an unsupported key, named in `extractEntities`' `unsupported`, which the proxy doesn't log yet (#23); a switched-off regex is named there too. A bare entity id string in `include` is taken as that entity, with no note, and an exclude still wins over it.

Supported keys: `entity_id`, `domain`, `area`, `label`, `device`, `integration`, `name` (against `friendly_name`), `group`, `template`, and `state`/`attributes` (volatile, so over-included). Values may also arrive in HA's selector object form `{ custom: …, active_choice: 'custom' }`; `coerceVal` uses `active_choice` to pick the real key. Still unsupported: `not`/`and`/`or`, `floor`, `device_manufacturer`, `device_model`, `last_changed`.

`filter: template:` is rendered over the control ws (`collectTemplates` → `render_template` → real ids scraped from the output). `render_template` is a **subscription**: HA answers `result: null`, then pushes events, so `renderTemplate()` takes the first event and unsubscribes. Don't route it through `rpc()`, which resolves on `result`.

## Run modes (auto-detected)

- **Add-on** (`SUPERVISOR_TOKEN` present): reads `/data/options.json`, precomputes the allowlist through the Supervisor proxy `ws://supervisor/core/websocket` with `SUPERVISOR_TOKEN` (no long-lived token), and proxies to `http://homeassistant:8123`. `config.yaml`'s option defaults apply: port `8100`, `scope_per_connection` on.
- **Dev/CLI**: reads the environment (`HA_TOKEN`, `HA_BASE`, `DASH_PATHS`, `ALWAYS_FORWARD`, `NEVER_FORWARD`, `STRIP_ENTITIES`, `PORT`, `SCOPE_PER_CONNECTION`, `SCOPE_BY_USER`, `ALLOW_WS_URL`, `ALLOW_TOKEN`). Its fallbacks differ: port `8099`, scoping off. The tests run the proxy this way against `test/mock-ha.mjs`.

## Caveats and lessons

- **Frontend JS bundles still load** (cached after the first visit). This targets the entity firehose, the part that scales with instance size.
- **The allowlist recomputes live.** A persistent control ws (`startController` in `ha_ws_trim_proxy.mjs`) builds it at boot, then subscribes to `lovelace_updated` and the registry events and rebuilds (debounced 1.5 s), reconnecting when dropped. A rebuild only reaches **new** ws connections (HA can't amend a live `subscribe_entities`), so since 0.2.3 a rebuild that **adds** entities drops the open bridges; the frontend reconnects and re-subscribes by itself. Removals deliberately don't churn connections. A new dashboard in the `dashboards` option still needs a restart (options are read at boot). If the control ws can't reconnect, the proxy keeps serving the last allowlist it had.
- **Registries (entity, device, area) aren't trimmed**; they pass through in full. If load is still heavy after entity trimming, they're the next lever.
- **Reachability.** The add-on must reach `http://homeassistant:8123`. `host_network: true` can break the internal `homeassistant` and `supervisor` DNS names; the `ha_base` and `allow_ws_url` options pin them to IPs if startup fails (for example `ha_base: http://192.0.2.10:8123`).
- **No armv7.** The base image, `node:26-alpine`, is built for amd64 and arm64 only: Node 24 and later publish no armv7 build. Home Assistant itself dropped armv7 in 2025.12, and an armv7 install no longer receives add-on updates, so `config.yaml`'s `arch` lists `amd64` and `aarch64`.
- **Auth through the proxy.** The first load does a normal HA login against the proxy's origin. If login loops or returns 400, HA's `http:` integration may need `use_x_forwarded_for` and `trusted_proxies` for the add-on.
- **Trusted-network (password-less) kiosk login needs `host_network: true`.** With a mapped port, Docker rewrites every client to the gateway `172.30.32.1` before the proxy sees it, so `X-Forwarded-For` carries the gateway, not the browser. With host networking HA sees the proxied request from the **host itself**, so `trusted_proxies` needs `127.0.0.1`/`::1` (and the host's LAN IP, if the add-on reaches HA through it), and `trusted_networks` lists the kiosk subnet. Keep a `type: homeassistant` provider alongside, or password login is gone. Without `host_network`, adding `172.30.32.1/32` to `trusted_networks` also works, but it trusts **all** proxied traffic: acceptable only for a kiosk on a trusted LAN.
- **IPv4-mapped IPv6 in `X-Forwarded-For`.** Node reports dual-stack clients as IPv4-mapped IPv6 (`::ffff:192.0.2.50`), and HA's `trusted_networks` matches plain IPv4 subnets, so a mapped address silently fell through to the password prompt. The proxy strips the `::ffff:` prefix in a `proxyReq` handler. It was diagnosed with a temporary echo endpoint. A long-lived token can read the add-on's log, though, if its user is an admin: Home Assistant serves `/api/hassio/addons/<slug>/logs` to an admin's token and answers 401 to anyone else (`PATHS_ADMIN` in core's `homeassistant/components/hassio/http.py`).
- **Never flatten the `X-Forwarded-For` chain** (fixed in 0.2.3, upstream issue 9). The normalization was first written as `proxyReq.setHeader('x-forwarded-for', ip)`, which *replaced* the chain with the immediate peer. The proxy library's `xfwd` (`http-proxy-3`, as `http-proxy` before it) **appends** our hop to XFF, XFP and X-Forwarded-Port, so behind any other reverse proxy HA got one XFF entry and two XFP entries, and `forwarded.py` raises `HTTPBadRequest` when `len(forwarded_proto) not in (1, len(forwarded_for))`: a hard 400 on every request. Normalize each entry **in place**; never rebuild the header from one IP. `proxy.ws()` doesn't fire `proxyReq`, so the ws path has its own `proxyReqWs` handler, or upgrades keep the `::ffff:` form.
- **Rebuild, not Restart.** A locally built add-on bakes the code into its image (`COPY` in the Dockerfile), so code changes need a **Rebuild**; so does a change to `config.yaml`'s `host_network`. HA's `http:` and `auth_providers` need a full **Core restart**, not a YAML reload.

## Security

The add-on needs no long-lived token: it uses `SUPERVISOR_TOKEN`. A dev run needs one (`HA_TOKEN`); rotate it when you're done, and never commit it (`.gitignore` covers `secrets.local.*` and `*.local.json`).
