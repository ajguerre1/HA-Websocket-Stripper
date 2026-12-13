# Releases: HA-Websocket-Stripper

How this project reaches its users (agentic SDLC v3.0, guide §7). Written at adoption; Alvaro decides changes.

- **Environments:** every Home Assistant that has added this repository (`https://github.com/ajguerre1/HA-Websocket-Stripper`) as an add-on repository, Alvaro's among them. Each one builds the add-on itself from `websocket-stripper/Dockerfile`: `config.yaml` has no `image`, so no image is published anywhere.
- **Method:** a merge to `main` that changes `websocket-stripper/config.yaml`'s `version`. The Supervisor clones the repository's default branch, reloads it every 3 hours or when someone checks for updates, and offers the update when that `version` differs from the installed one; an install with auto-update on takes it unasked. So that merge publishes the update to every install. A merge without a version change still reaches every new install and every Rebuild, so `main` stays releasable.
- **Change window:** none.
- **Release gate:** none. Alvaro decides each release and tags it; agents do neither.
- **Tags:** `vYYYY.MM.N`, the Nth release of that month, from the add-on's next release on. `config.yaml`'s `version` is the tag without its `v`, and `package.json`, `package-lock.json` and `VERSION` in `ha_ws_trim_proxy.mjs` match it (`test/config.test.mjs` checks). The earlier tags, `v0.0.1` to `v0.2.3`, stay (0.3.0 and 0.3.1 have none), and `2026.12.1` reads as newer than `0.3.1`.
- **Monitoring:** since 2026-12-13, an automation on Alvaro's Home Assistant, kept in his private home-assistant repo, watches the Supervisor's `Running` sensor for this add-on ([#2](https://github.com/ajguerre1/HA-Websocket-Stripper/issues/2)). When the add-on has been stopped for 5 minutes it alerts, and when it runs again after such a stop it says so; shorter stops (an update, a restart, the watchdog) stay quiet. It can't see a proxy that runs but stops answering: the add-on's log shows that.
- **Alert channel:** a push to Alvaro's phone and a Home Assistant notification.

## Release

1. The agent writes the release notes from the PRs merged since the last tag (`gh pr list --state merged --base main`) as a new top entry in `websocket-stripper/CHANGELOG.md`, which Home Assistant shows as the add-on's changelog.
2. When Alvaro asks for the release, the agent opens a release PR that sets the version in `config.yaml`, `package.json` (`npm version <version> --no-git-tag-version`, which also updates `package-lock.json`) and `VERSION` in `ha_ws_trim_proxy.mjs`. It's critical-lane, so it merges when Alvaro approves, and that merge publishes the update.
3. Alvaro tags the merged commit `vYYYY.MM.N`.
4. Alvaro's Home Assistant updates the add-on, by his hand or by auto-update, with its backup preference on **Backup before update**. Agents never update it (`AGENTS.md`).
5. After the update, an agent checks, read-only and through Home Assistant (`AGENTS.md`, Live systems). It reads the log in Settings → Apps (Add-ons on older releases) → WebSocket Stripper → Log, or from a shell on the Home Assistant host with `ha apps logs <slug>` (`ha addons` still works but is deprecated), where `<slug>` is the installed slug `ha apps` lists, ending `_websocket_stripper_scoped`. It checks that the add-on is running; that its log shows `ha-ws-trim-proxy v<version> starting`, then a `union allowlist for` line and no `ERROR`; and `get_states trimmed <n> -> <m>` lines follow as the kiosks reconnect.

## Roll back

- **Alvaro's Home Assistant:** Alvaro restores the add-on's update backup (Settings → System → Backups), selecting only this add-on. It holds the add-on and its data, so the previous version comes back. That backup exists only on Home Assistant OS, and only if the preference above was on. With auto-update on, the Supervisor would apply the bad version again, so auto-update stays off for the add-on until the fix ships.
- **Every other install:** the Supervisor offers whatever version `main` carries whenever it differs from the installed one, so lowering `version` would offer every install a downgrade. Never lower it. Roll forward instead: revert the change on `main` through a PR, then release that with the next version, `vYYYY.MM.N`, as in Release above. Tags are never deleted.
