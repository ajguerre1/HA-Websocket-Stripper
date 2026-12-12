# HA-Websocket-Stripper: agentic SDLC state

On v3.0 through PR #1, opened 2026-12-12. The weekly maintenance task reads the friction log (guide §12).

## Friction log

One row each time the standard or `AGENTS.md` got in the way.

| Date | What happened | What would fix it |
|---|---|---|

## Open

What adoption left open, each with its issue number.

- Monitoring: a health check and alert for the running add-on, which `RELEASES.md` names once Alvaro decides them ([#2](https://github.com/ajguerre1/HA-Websocket-Stripper/issues/2)).
- An install that saved `scope_per_connection: false` keeps scoping off after the update to 0.3.1, and nothing says so ([#3](https://github.com/ajguerre1/HA-Websocket-Stripper/issues/3)).
- `repository.yaml` names the parent's URL and its maintainer; it should name this fork and Alvaro. (`README.md`'s install step gives the parent's URL too.) ([#4](https://github.com/ajguerre1/HA-Websocket-Stripper/issues/4))
- Move the add-on from Node 20, which is past its end of life, to the current LTS, with `npm ci` in the Dockerfile; today it runs `npm install` from `package.json` alone ([#5](https://github.com/ajguerre1/HA-Websocket-Stripper/issues/5)).
- Take the parent's 0.2.5 fixes ([#6](https://github.com/ajguerre1/HA-Websocket-Stripper/issues/6)).
