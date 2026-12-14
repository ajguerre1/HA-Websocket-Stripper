# AGENTS.md: HA-Websocket-Stripper

This project follows agentic SDLC v3.0 (`ajguerre1/agentic-sdlc`, `AGENTIC_SDLC.md`). That guide decides anything this file doesn't cover. Where this file is more specific, this file wins.

## Project

- **What it is:** a Home Assistant add-on (Home Assistant now calls them apps): a Node reverse proxy that serves the real HA frontend but trims the entity websocket (`get_states`, `subscribe_entities`) to the entities each configured dashboard uses. It all lives in `websocket-stripper/`: `ha_ws_trim_proxy.mjs` is the proxy, `lovelace_extract.mjs` finds the entities a dashboard uses, and `config.yaml` and `Dockerfile` make the add-on. How it works, and why: `docs/architecture.md`. The options: `websocket-stripper/DOCS.md`.
- **Fork:** a public fork of `GabrielGoldsteinAnidea/HA-Websocket-Stripper` (the `upstream` remote). Home Assistant installs this add-on from this fork's `main`: Alvaro's runs it as a local add-on, deployed by hand from `main`, and any other Home Assistant through this repository (`docs/agentic-sdlc/RELEASES.md`).
- **Stack:** Node, ES modules (`.mjs`), with `http-proxy-3` and `ws`; tests on `node:test`. The add-on ships on `node:26-alpine`, for `amd64` and `aarch64`, and each Home Assistant builds it from the Dockerfile.
- **Modules:** E (releases, `docs/agentic-sdlc/RELEASES.md`) and P (public repo).
- **Live systems:** the add-on runs on Alvaro's Home Assistant. Agents may read its logs and state through Home Assistant: the `home-assistant` MCP tools, or the machine-wide store as Alvaro's global `CLAUDE.md` says, never a token in a file. A read changes nothing there. Agents never restart, rebuild, update, reconfigure or uninstall it without Alvaro's go in the session, and afterwards they put back what they changed. Tests drive the real proxy against `websocket-stripper/test/mock-ha.mjs`, never a real Home Assistant.

## Checks (run before every PR; CI's `gate` runs the same)

```text
cd websocket-stripper
npm ci
npm test
```

There's no lint, typecheck or build step. CI runs the tests on the Node major the Dockerfile ships (26 today); locally, a newer Node is fine.

## Lanes

- **Critical** paths are the ones in `.github/CODEOWNERS`: GitHub waits for Alvaro's approval before merging.
- **Routine** is everything else: it merges when CI passes.
- **The agent rule.** Code that acts on a live system, moves money, handles credentials, deletes data or deploys goes under a critical path. Otherwise, add its path to CODEOWNERS in the same PR.

This project's critical paths:
- `websocket-stripper/ha_ws_trim_proxy.mjs`: it sits between every dashboard and Home Assistant. It relays the auth exchange, reads the browser's token to scope a connection, rewrites the `X-Forwarded-For` that trusted-network login relies on, and decides what each connection receives.
- `websocket-stripper/lovelace_extract.mjs`: it decides which entities are allowed through.
- What the Supervisor reads, wherever it sits in the repo: `config.yaml`, `config.yml` and `config.json` (today `websocket-stripper/config.yaml`: the port, the permissions `host_network`, `homeassistant_api` and `hassio_api`, the options and their defaults, and `version`, which publishes an update); `Dockerfile*`, since it builds from `Dockerfile.<arch>` before `Dockerfile`; `build.yaml`, `build.yml`, `build.json` and `apparmor.txt`; and `repository.yaml`, `repository.yml` and `repository.json`, the repository Home Assistant installs from.
- `.npmrc`, anywhere: npm reads it in the directory it runs in, and a `node-options` line there preloads code into every `npm test`.
- `websocket-stripper/test/`, the guards and what they run on: `mock-ha.mjs` and `fixtures.mjs`; `proxy.test.mjs` (an empty allowlist is never forwarded, trimming, batched frames included, `X-Forwarded-For`), `proxy.scoping.test.mjs` (a scope narrows, `subscribe_events` included, its catch-all forms too, and falls back to the union, never to nothing), `proxy.redirect.test.mjs` (a redirect points back at the origin the browser used, and a companion-app `redirect_uri` is left alone), `proxy.deprecation.test.mjs` (the HTTP path raises no deprecation warning), `proxy.filters.test.mjs` (the `X-Forwarded-For` chain, decoys stay out, what the extractor couldn't use is logged once), `config.test.mjs` (`host_network`, the defaults, the versions in step), and the `extract.*.test.mjs` tests (exclude wins, a name filter never becomes the whole instance, group members with no state stay out, a catastrophic regex is cut off, nested shapes included, an empty filter entry is skipped).

## Workflow (guide §4)

1. Use one branch and one Orca worktree per task.
2. Write the code and its tests, then run the checks above.
3. Open the PR, using Conventional Commits, with `Closes #n`, the lane and the check output.
4. Run one fix round: fix or answer every review thread, and resolve it. Anything for later becomes an issue labelled `follow-up`.
5. Run `gh pr merge --auto --squash`. If `main` moves on, run `gh pr update-branch`.
6. Clean up once the PR is merged or closed: the branch, the worktree and the scratch (guide §5).

## Never

- Merge by hand, approve a PR, or use admin bypass.
- Force-push, rewrite published history, or delete `main`, `state` or a tag.
- Create a release tag, decide a release, or change `config.yaml`'s `version` unless Alvaro asked for that release. There's no release gate.
- Act on a live system (guide §7), apart from the reads **Live systems** allows. Never restart, rebuild, update, reconfigure or uninstall the add-on on Alvaro's Home Assistant without his go in the session; afterwards, put back what you changed.
- Push anywhere but `origin`, this fork. Never push to `upstream`, and never open, comment on or reference issues or PRs in the parent repo.
- Read, print or commit credentials.
- Get around a refusal. Say what was refused, and ask.

## Project notes

- **`main` is what ships.** Every Home Assistant that added this repository builds from `main`: a merge reaches new installs and any Rebuild, and a change to `config.yaml`'s `version` offers the update to all of them. Alvaro's isn't one of them: it runs a local copy, which changes only when a release is deployed to it (`docs/agentic-sdlc/RELEASES.md`).
- **The versions move together:** `config.yaml`'s `version`, `package.json`'s and `package-lock.json`'s, and `VERSION` in `ha_ws_trim_proxy.mjs`; `test/config.test.mjs` checks. From the next release the version is `YYYY.MM.N`.
- **The add-on's defaults are intended:** port `8100`, `scope_per_connection` on, `host_network: true`. The code's own fallbacks for a dev run (port `8099`, scoping off) aren't the add-on's.
- **Never forward an empty allowlist.** HA reads an empty `entity_ids` as no filter: the whole firehose. Every fallback, scoping's included, lands on the union.
- **`X-Forwarded-For`:** normalize each entry in place and never rebuild the chain; the ws path needs `proxyReqWs` as well as `proxyReq` (`docs/architecture.md`).
- **A fix from the parent** comes in by cherry-pick, onto a branch from this fork's `main`, through a PR here.
- **Public repo, no site data.** No real hostnames, IPs, Home Assistant URLs, user ids, entity ids or dashboard names in code, tests, docs, commits, issues or PRs. Use `homeassistant.local`, `192.0.2.x`, and invented dashboards (`kitchen-panel`) and entities.
- **Credentials.** The add-on needs only `SUPERVISOR_TOKEN`, which the Supervisor gives it. An agent that needs Home Assistant loads the machine-wide store: load it, never read it, and never copy a token into a file here, `secrets.local.*` included.
