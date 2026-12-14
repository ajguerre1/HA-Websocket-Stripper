# Changelog

## 2026.12.2

No option's default changed in this release.

**auto-entities filters that matched nothing now work.** A comparison such as `state: "< 20"` on a
low-battery card was compared as exact text and matched nothing, so the card stayed empty. It now
works as it does in auto-entities, and so do `$$…` (match a list or object attribute as JSON) and
`30 m ago` (a timestamp's age). An empty entry in a filter list, which the visual editor can leave
behind, used to fail the whole dashboard, so every card on it showed "unavailable"; it is now
skipped. A bare entity id in `include` is taken as that entity, and an `exclude` still wins over
it.

**A dashboard regex of the catastrophic shape can no longer stall every panel.** A filter's
`/regex/` runs on the add-on's one event loop, which relays every panel, and a pattern with a
repeated group holding another quantifier or an alternation, such as `/^(\w+\s?)+$/` or
`/^((a+))+$/`, can backtrack for minutes on a single value. Such a pattern now runs under a 50 ms
limit per value and, if it hits the limit, is switched off until the add-on restarts; the cards it
fed lose those entities, so rewrite it without the nested quantifier. A slow pattern of another
shape isn't caught, so keep dashboard regexes simple.

**The log says what a dashboard's filters couldn't use.** A filter key the add-on doesn't know, an
empty entry, a template that didn't render and a switched-off regex each blank part of a card. The
log now lists them under the dashboard, as `<dashboard>: unsupported: …` lines, once, and again
only when the list changes, with `<dashboard>: unsupported filters: none now` once they're fixed.
The first start after this update lists whatever your dashboards already have.

**Catch-all event subscriptions are filtered.** 2026.12.1's two known gaps are closed. A
`subscribe_events` with `event_type: "*"` now receives only the state changes its allowlist
allows, like one with no event type. And on a catch-all subscription, events that aren't state
changes, such as `automation_triggered`, are no longer dropped.

**No deprecation warning on Node 26.** The add-on's HTTP layer moves from `http-proxy`, which is
no longer maintained, to `http-proxy-3`, a maintained rewrite that behaves the same, so the
`[DEP0060]` warning 2026.12.1 logged is gone.

The auto-entities fixes and the regex limit come from the upstream add-on's 0.2.6-beta1. This
release also catches nested regex shapes that upstream's check misses, and keeps `exclude` winning
over a bare entity id.

## 2026.12.1

Versions now follow the release date: `YYYY.MM.N`, the Nth release of that month. Home Assistant
reads 2026.12.1 as newer than 0.3.1. No option's default changed in this release.

**Node 26, and no armv7.** The add-on was built on Node 20, which is past its end of life. It now
builds on `node:26-alpine`, the current Node LTS, and installs exactly what `package-lock.json`
pins (`npm ci`) where it used to resolve its dependencies afresh on every build. That image exists
for `amd64` and `aarch64` only, and Node 24 and later publish no armv7 build, so `armv7` is no
longer a supported architecture. Home Assistant itself dropped armv7 in 2025.12. On Node 26 the
log shows one `[DEP0060] DeprecationWarning` about `util._extend` after the first request. It comes
from the `http-proxy` library and is harmless.

**`subscribe_events` no longer bypasses the allowlist.** A client that subscribed to state changes
through the older `subscribe_events` call received every state change on the instance, and a
batched frame (a JSON array, which Home Assistant sends once a client asks for coalescing) passed
every filter untrimmed. State changes on that path are now trimmed to the connection's own
allowlist, per-connection scope included, and the subscription waits until the scope is known, as
`get_states` and `subscribe_entities` already did. Every message inside a batched frame goes
through the same filter as a single message.

**Cards that name a device id get that device's entities.** Any value on a card that is a
registered device id, under any key, now adds that device's enabled entities to the dashboard's
allowlist, where those cards used to come up empty.

**No redirect loop behind an HTTPS terminator.** Behind a reverse proxy that ends TLS, the proxy
rewrote a redirect's host but not its scheme, so the page bounced between `https://` and `http://`.
Redirects, and the login flow's `redirect_uri` and `hass_url`, now point back at the origin the
browser used. The companion app's `homeassistant://auth-callback` is left alone, and a relative
redirect keeps its path.

**The log says at boot whether per-connection scoping is on.** 0.3.1 turned `scope_per_connection`
on by default, but an install that had saved `false` keeps it, and nothing said so. Right after the
`mode:` line, the log now shows `per-connection scoping: on, <n> user scope(s)`, or a
`per-connection scoping: OFF` line that says where to turn it on.

**The repository names this fork.** `repository.yaml` names `ajguerre1/HA-Websocket-Stripper` and
its maintainer.

The `subscribe_events`, device-id and redirect fixes come from the upstream add-on's 0.2.4 and
0.2.5, adapted to per-connection scoping.

Known gaps, to be fixed in a later release: a subscription with `event_type: "*"` is not filtered
and still receives every state change, and on a subscription with no event type, other events
about an entity outside the allowlist (`automation_triggered`, for example) are dropped along with
that entity's state changes.

## 0.3.1

**Websocket compression on the browser leg.** The `ws` library does not enable compression on the
server side by default, so putting this proxy in front of Home Assistant silently removed
`permessage-deflate` from the connection to the browser. The proxy now negotiates it, as Home
Assistant does; a client that does not offer it is unaffected. Cherry-picked from upstream PR #14.

`ha_ws_trim_proxy.mjs` now reports the same version as `config.yaml`.

**New defaults.** The add-on listens on `8100` (it was `8099`), and `scope_per_connection` is on.
An update keeps the options an install has saved: a new default applies only to an option it never
saved. So an install whose saved options hold `scope_per_connection: false` keeps scoping off after
this update, and one that saved `port: 8099` keeps that port. Check both on the add-on's
Configuration tab. With scoping on, the log shows a `per-connection scoping ON` line once the
allowlist is built.

## 0.3.0

**Per-connection scoping, off by default** (`scope_per_connection`). The allowlist is the union of
every configured dashboard and every connection gets all of it, so adding a dashboard grows what
*every other* kiosk receives — the trim erodes as the list grows and nothing says so. Measured on a
50-dashboard fleet: a panel held **535** entities where its own dashboard needed **148**, and adding
three dashboards took one panel from 149 to 187 without that panel being touched. Tuning cannot fix
it — 183 of those entities appeared on exactly one dashboard, and only 125 on all 50.

The websocket is a separate connection from the page load, so it carries no dashboard path. It does
carry an `auth` frame, and one `auth/current_user` call says which HA user it belongs to. With the
option on, a connection receives only the dashboards mapped to its user in `scope_by_user` — keyed
on the user **id**, which survives a rename where a display name does not. **Every** fallback lands
on the union: unknown user, no mapping, a scope naming an unserved dashboard, a lookup that fails or
times out. So an unconfigured or misconfigured install behaves exactly as it did before rather than
being narrowed, and an *empty* allowlist is still never forwarded, because HA reads that as "no
filter".

The lookup runs on a **separate short-lived socket**, not the browser's. It has to: HA requires
message ids to increase on a connection, so injecting a command onto the browser's socket either
collides with the frontend's sequence or poisons every later message on it. For the same reason,
holding a frame while the lookup completes holds **every** frame after it — releasing one out of
order would earn an `id_reuse` rejection on the frame the frontend is waiting for. The lookup starts
the moment the token crosses, overlapping the browser's own auth round trip, and happens only then:
an access token is good for 30 minutes, but HA never re-checks one on an already-open socket, so a
page up for hours holds a long-expired token beside a perfectly healthy connection.

**Allowlist growth now recycles only the connections it affects.** Previously any growth dropped
every open connection, so a registry event anywhere — a device renamed, an entity added somewhere
unrelated — reconnected every kiosk at once. On that fleet: 8 whole-fleet reconnect storms in 76
minutes, of which 16 of 20 recomputes were registry churn and exactly 1 was a dashboard edit.

The test mock now enforces HA's increasing-id rule, so anything that reorders frames fails loudly
rather than passing here and breaking against a real instance.

## 0.2.3 — 2026-08-23

Filter resolution and reverse-proxy fixes, all from reported issues.

**auto-entities globs and regexes now work on every filter key** (#10). Only `*` globs were
ever understood, and a `/regex/` was escaped as literal text — so `/^sensor\.pv_.*_power$/`
compiled to `^/\^sensor\\\.pv_.*_power\$/$` and matched nothing, leaving those cards
"unavailable". The matcher is now a port of auto-entities' own (`src/match.ts`): a `/regex/`
is used as-is and deliberately **not** anchored, a glob is anchored, otherwise exact
equality. Crucially it now applies to **every** key — `domain`, `area`, `label`, `device`,
`integration`, `name` — not just `entity_id`, matching upstream.

**HA's selector object form is understood for `entity_id` and `domain`** (#4). The visual
editor stores values as `{ custom: "input_boolean.bypass_*", active_choice: "custom" }`.
That was handled for `area`/`label`/`device`/`integration` but not for `entity_id`/`domain`,
where it stringified to `"[object Object]"` and matched nothing.

**`filter: template:` cards resolve** (#4). Their entity list only exists after HA renders
the Jinja, so a structural walk could never see it. The proxy now renders those templates
over its existing control connection (`render_template`, taking the first result and
unsubscribing) and takes the real entity ids from the output. A template that errors or
times out contributes nothing and no longer affects the rest of the dashboard.

**Group members are pulled in transitively** (#4). A card naming only a group — or expanding
one client-side, like `enhanced-shutter-card`'s `show_group_members` — left every member
stripped, because the members appear nowhere in the dashboard config. Any allowlisted entity
now contributes its `entity_id` attribute members. The auto-entities `group:` and `name:`
filter keys are supported for the same reason.

**The X-Forwarded-For chain is preserved** (#9). The handler that normalizes IPv4-mapped IPv6
used `setHeader`, replacing the whole chain with our immediate peer. Since http-proxy
*appends* our hop to all three forwarded headers, anything running another reverse proxy in
front (Caddy, nginx, Traefik) sent HA `X-Forwarded-For` with 1 entry and `X-Forwarded-Proto`
with 2 — and HA's forwarded middleware raises `HTTPBadRequest` on
`len(forwarded_proto) not in (1, len(forwarded_for))`. Result: a hard **400 on every request**
through the add-on while `:8123` worked fine. Entries are now normalized in place, so the
counts stay in step and the real client IP survives the upstream hop (which also lets
`trusted_networks` see the browser rather than the proxy). The same normalization now applies
to websocket upgrades, which never fired the HTTP-only hook.

**Open dashboards pick up a grown allowlist by themselves** (#7). `subscribe_entities` is
sent once per connection and HA can't amend a live subscription, so a rebuild only ever
affected *new* connections — an already-open kiosk kept its original entity list until
someone reloaded the tab. When a rebuild **adds** entities, affected connections are now
dropped; the frontend treats that as an ordinary disconnect and reconnects against the
current allowlist. Removals deliberately don't churn open connections.

Tests: 44 → 75.

## 0.2.2 — 2026-07-29

**An empty allowlist is never forwarded as "no filter".** HA parses `subscribe_entities` as
`set(msg["entity_ids"]) or None`, so an *empty* `entity_ids` doesn't mean "subscribe to
nothing" — it means **no filter at all**. Any condition that produced an empty allowlist
therefore inverted this add-on's entire purpose: it relayed every entity on the instance.
Observed live on a ~3,600-entity instance, where it drove the process into the 2 GB heap
limit (`FATAL ERROR: Reached heap limit`) every 30–130 s in a Supervisor restart loop.

The condition that triggered it was a plain misconfiguration, made likely by this add-on's
own defaults:

- **`dashboards` no longer defaults to `fridge-status` / `home-status` / `dashboard-deck`.**
  Those are the author's own dashboards; on anyone else's instance every `lovelace/config`
  returns `config_not_found`, the union comes back empty, and the firehose follows. Since
  reinstalling an add-on resets options to their defaults, a fresh install landed straight in
  that state. The default is now `[]`.
- **`/api/websocket` is refused whenever the allowlist is empty**, not only before the first
  build, with the reason named in the log. A second guard in the relay drops the connection
  rather than ever sending an empty `entity_ids`.
- **A failed dashboard fetch now logs the dashboards that *do* exist**
  (`lovelace/dashboards/list`), so `config_not_found` answers its own question instead of
  repeating forever.
- **No dashboards configured no longer exits** — that only moved the restart loop into the
  Supervisor. The add-on stays up, refuses to strip, and says which option to set.

**Survive a Home Assistant restart.** Rebooting HA killed the add-on and left it in a
crash-restart loop that never recovered on its own. Three separate causes:

- **Unhandled socket error on an in-flight ws upgrade.** A raw upgrade socket arrives with
  no `'error'` listener, and `http-proxy` only attaches one after HA answers `101`. When HA
  goes down it resets every in-flight stream at once (camera / Assist sockets), and a reset
  in that window reached Node as an unhandled `'error'` event — `throw er` /
  `read ECONNRESET` — taking the whole process down. The upgrade handler now claims the
  socket's errors first, and network errnos anywhere else are caught process-wide instead of
  being fatal.
- **`process.exit(2)` when the first allowlist couldn't be built.** The add-on and HA core
  restart together, and core takes minutes to answer, so the restarted add-on exited within
  ~300 ms — over and over, until the Supervisor gave up. The control connection now retries
  with the same backoff it already used for later drops, and never exits for a transient
  failure. A bad token is reported loudly and retried rather than crash-looped.
- **The proxy now listens before HA is reachable**, so it is already serving the moment core
  comes up. Until the first allowlist exists, `/api/websocket` upgrades are refused with a
  `503` (the frontend retries on its own) rather than answered with an *empty* allowlist,
  which would have shown every card as "unavailable" until a manual kiosk reload.

A restarting HA also comes back in stages, which used to leave the allowlist wrong:

- **A rebuild after reconnect now merges instead of replacing.** Core answers `auth_ok` and
  `get_states` before lovelace serves configs and before the state machine has finished
  loading, so a rebuild in that window legitimately comes back short — and since no dashboard
  edit follows a restart, nothing would ever rebuild it. Cards would have stayed "unavailable"
  indefinitely. Over-including is harmless by design here; under-including breaks cards. An
  actual dashboard/registry edit still replaces, so removals still take effect.
- **`buildAllow()` bails when *every* dashboard config fails** — an HA that authenticates but
  isn't serving lovelace yet — so the caller retries instead of committing an empty allowlist.
  A *single* dashboard failing is still tolerated: that's a typo'd `url_path`, and it must not
  stop the others from being served.
- **A wedged HA is covered too**: the control connection has a handshake timeout, so a core
  that accepts the TCP connection but never completes the ws handshake still triggers a
  reconnect rather than hanging silently.

Two deliberate trade-offs, both of which swap a loud failure for a quiet one:

- A genuine misconfiguration now presents as "running" rather than "stopped". To keep it
  diagnosable, after six failed attempts the log names the `ha_base` / `allow_ws_url` options,
  DNS errnos are excluded from the process-level guard, and a malformed `allow_ws_url` still
  exits with a clear message.
- `auth_invalid` no longer exits (that just moved the restart loop into the Supervisor), but
  retries on a ≥60s floor — in dev/CLI mode the control connection authenticates against HA
  directly, and a faster loop would walk into `login_attempts_threshold` / `ip_ban`.

Also: repeated failures are collapsed in the log (one line, then a periodic count) instead of
flooding hundreds of identical `ECONNREFUSED` lines per second while HA is down.

## 0.2.1 — 2026-07-19

- Remove the inert `ports:` / `ports_description` mapping from `config.yaml`. Under
  `host_network` a Docker port map does nothing, so it only duplicated (and could drift
  from) the functional `port` option. The `port` option is now the single source of truth
  for the listen port. No behavior change — the add-on still binds `8099` by default.

## 0.2.0 — 2026-07-18

- **auto-entities `area` / `label` / `device` / `integration` filters now resolve** (#4).
  The proxy fetches the area/device/entity/label registries and expands these filters the
  way HA's frontend does, instead of silently forwarding nothing — so cards filtered by
  label/area no longer show entities as "unavailable" and you don't have to hand-list them
  in `always_forward`. Volatile filters (`state` / `attributes`) now over-include (an
  entity that doesn't match right now is still forwarded so the card can show it when it
  does). The allowlist also rebuilds on registry changes, not just dashboard edits.
- **Configurable `port` option** (#6) — move the add-on off `8099` when it collides with
  another add-on (e.g. Zigbee2MQTT). Needed because `host_network` makes the Network tab
  unable to remap the port.
- **Allowlist recompute now logs the added/removed entity diff** (#7), not just the total,
  so you can see exactly what a dashboard edit changed.
- **Defensive egress filter** (PR #1): `subscribe_entities` event payloads (`a`/`c`/`r`)
  are re-filtered to the allowlist on the way to the browser — a no-op today, but a
  guarantee the firehose can't leak if a future HA ignored the `entity_ids` subscription.
- Added a test suite (`npm test`, `node --test`): unit tests for the extractor + registry
  resolver, and integration tests that spawn the real proxy against a mock HA.

## 0.0.1 — 2026-06-19

Initial public release.

- Reverse proxy that serves the real Home Assistant frontend but trims the entity
  websocket (`subscribe_entities` / `get_states`) to each dashboard's allowlist, so
  kiosk / wall-panel dashboards load fast on large instances — with full fidelity.
- Runs with `host_network: true` so trusted-network (password-less) kiosk login works
  through the proxy; `X-Forwarded-For` is normalized to plain IPv4 (strips IPv4-mapped
  IPv6 `::ffff:` so it matches IPv4 `trusted_networks` subnets).
- Options: `dashboards`, `always_forward`, `never_forward`, `strip_entities`, plus
  `ha_base` / `allow_ws_url` to pin the HA / supervisor URLs to IPs if host networking
  breaks the internal DNS names.
