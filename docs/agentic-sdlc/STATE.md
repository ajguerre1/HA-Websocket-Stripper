# HA-Websocket-Stripper: agentic SDLC state

On v3.0 through PR #1, opened 2026-12-12. The weekly maintenance task reads the friction log (guide §12).

## Friction log

One row each time the standard or `AGENTS.md` got in the way.

| Date | What happened | What would fix it |
|---|---|---|

## Open

What adoption left open, each with its issue number. None has an issue yet.

- `repository.yaml` names the parent's URL and its maintainer; it should name this fork and Alvaro. (`README.md`'s install step gives the parent's URL too.)
- Take the parent's 0.2.5 fixes.
- Move the add-on from Node 20, which is past its end of life, to the current LTS, with `npm ci` in the Dockerfile; today it runs `npm install` from `package.json` alone.
