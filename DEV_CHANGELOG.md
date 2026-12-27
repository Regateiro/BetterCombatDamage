# Development changelog

Technical notes for maintainers. Player- and GM-facing notes live in
[CHANGELOG.md](CHANGELOG.md). Older technical history is available in the git
log and release tags.

## [1.4.1] - 2026-12-27

### Changed

- Updated dnd5e relationship verification to 2.4.41.
- Integration note: the parent system now includes `deltas` in update options
  for `applyTempHP`, `_rest`, critical death-save revival and advancement
  completion. The module's existing `opts.deltas` path consumes these on every
  client without changing module event logic.
- Added a `make check` target combining lint, format-check and unit tests.

## [1.4.0] - 2026-12-13

### Added

- `RESOURCES` table in `utils.js` describing every displayable resource (update
  path, pre-update reader, gating setting and colour). The per-resource display
  itself (AHP/THP/HP/FP) already existed in 1.3.5; this release centralises the
  hard-coded logic into one table, so adding a resource now means adding one
  entry plus its settings. The table order remains AHP -> THP -> HP -> FP.
- `isDisplayable()` helper shared by the delta check and the display loop.
- `ScrollTextMode` constants for the existing mode strings, and a `MODULE_ID`
  constant used by both settings and libWrapper registration. The persisted
  values (`Enabled`/`Combat`/`Disabled`) and labels are unchanged.
- `deltasFromUpdateOptions()` fallback that reads the HP change the game system
  broadcasts as `opts.dhp` (the HP recovered by hit-die rolls), so clients that
  did not initiate the update can still show HP text.
- Text size is configurable: `scrollTextSizeMode` (`Fixed`/`Dynamic`),
  `scrollTextFixedSize` (default 48), `scrollTextMinSize`/`scrollTextMaxSize`
  (default 28/48) and `scrollTextMaxDamage` (default 50). `fontSizeFor()`
  resolves the size; fixed mode is the default, so split pool texts share one
  size. Dynamic mode scales between the bounds and reaches the maximum at the
  configured damage threshold.
- Tokens that are not visible or not renderable are skipped, matching the game
  system's behaviour.
- Unit tests (`node:test`, no Foundry required): pure-helper coverage in
  `test/utils.test.mjs` and hook lifecycle coverage in `test/module.test.mjs`
  with stubbed Foundry globals (47 tests).
- `test`, `clean` and variable-driven `lint`/`install` targets in the Makefile,
  plus a minimal `package.json` for the ES-module test runner.
- `.github/workflows/ci.yml` running lint, tests and packaging on pushes and pull
  requests, and `.github/workflows/release.yml` publishing a release (and the
  rewritten manifest) when a `v*` tag is pushed. Both require a tag ref and cover
  tests/`.mjs` files in lint.
- `.gitignore` entries for `node_modules/`, `coverage/`, `.eslintcache`, `*.log`
  and `.DS_Store`.

### Changed

- `updateActor` still prefers `opts.deltas` (as in 1.3.5), then falls back to the
  new `opts.dhp` value (the HP change reported by hit-die rolls; for `applyDamage`
  it is the pre-absorption/pre-clamp amount and is never used because `deltas` is
  always present), and finally to the local `preUpdateActor` snapshot.
- Rest recovery text already existed in 1.3.5 through the snapshot fallback and
  is unchanged: `_rest` performs a single `update(updateData, { isRest: true })`,
  so rest text is produced from the pre-update snapshot for the client that
  rested. HP and armor mastery recovery are shown, and a long rest also resets
  `hp.temp` and `hp.tempmax` to 0, which shows as a negative THP. Short-rest
  hit-die rolls are separate `rollHitDie` updates that carry `dhp`, so those show
  HP text on every client.
- The pre-update snapshot is always consumed, even when the deltas came from the
  update options, so it can never outlive the update it was captured for.
- `computeDeltas()` is now pure: it takes the stored snapshot plus the update
  payload; reading and clearing the snapshot moved to `consumePreUpdateValues()`.
- Settings are registered from a single `SETTINGS` table, and every setting is
  exposed as a getter on `BCDSettings`. The scroll-text mode is expressed through
  the exported `ScrollTextMode` constants (`ALWAYS` / `COMBAT` / `DISABLED`); the
  persisted values (`Enabled`, `Combat`, `Disabled`) and the settings labels are
  unchanged, so existing client settings keep working.
- The existing scroll-text mode gating is unchanged: "Always Enabled" shows text
  for every update, "Combat Only" only during active combat, and "Disabled" shows
  none. Default text suppression remains unconditional, so the module is still
  the sole provider of damage scrolling text.
- lib-wrapper registration is guarded: a missing/inactive lib-wrapper or a
  conflicting override now logs a warning/error instead of throwing, and the
  `{chain: true}` option was dropped.
- Manifest metadata: Foundry compatibility is now `minimum`/`verified` 10.303 and
  the dnd5e relationship is verified against 2.4.39 (minimum unchanged at 2.4.4).
  Dependency verified pins now match the installed versions: color-picker 1.8 and
  lib-wrapper 1.13.5.1 (minimums unchanged).
- Removed the `_mathjs` dependency from the manifest.

### Fixed

- `capturePreUpdateValues()` only stores a snapshot when the update payload
  actually touches a displayed resource; unrelated updates no longer leave an
  empty snapshot behind, and any stale snapshot for the actor is removed.
- `opts.deltas` is preferred over the new `dhp` fallback (including when
  `deltas.hp` is zero), documented and covered by a test. Damage reports `dhp` as
  the **pre-absorption/pre-clamp** amount, so it must never replace the net HP
  delta.
- The default scrolling text override no longer throws when another package has
  already overridden `_displayScrollingDamage`.

### Notes

- The game system already shows a single HP number for damage and hit-die
  updates on every client (`_onUpdate` → `_displayScrollingDamage(options.dhp)`).
  This module replaces that text with per-pool net values; who receives it is
  unchanged.
- Floating text during rests was already shown in 1.3.5 via the snapshot path.
  `_rest` performs one update without `dhp`/`deltas`, so the system itself shows
  nothing floating; the module covers it only on the client that rested, because
  rest updates do not broadcast deltas. The rest summary in chat is the system's
  and unchanged.
