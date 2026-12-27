# Better Combat Damage

FoundryVTT module for D&D 5e that enhances damage and scrolling text display.

## Target system

Built against **Sieg5e**, a modified dnd5e 2.4.x fork that lives in the sibling
`../dnd5e` checkout. It depends on fields the fork adds or redefines:

- `system.attributes.hp.armor` / `hp.armormax` — Armor Mastery HP (absorbed before HP)
- `system.resources.legres` — Fortitude Points (vanilla dnd5e: legendary resistance)

The updated Sieg5e system attaches signed deltas to update options for
`applyDamage`, `applyTempHP`, rests (`_rest`), critical death-save revival and
advancement completion (`{dhp, deltas: {thp, hp, fp, ahp}}`). The module reads
`opts.deltas` first because update options reach every client, then `opts.dhp`,
and only then the `preUpdateActor` snapshot, which exists solely on the client
that initiated the update.

- `applyDamage` passes the **pre-absorption/pre-clamp** amount in `dhp`. It is
  never used for damage because `deltas` is always present; `deltas.hp` is the
  net HP change. `deltas` also carries THP, AHP and FP changes.
- `applyTempHP`, `_rest`, critical death-save revival and advancement completion
  now include `deltas`, so their net changes display on every client. Rests
  include HP/AHP recovery and the long-rest THP reset.
- Short-rest hit-die rolls (`rollHitDie`) pass the HP actually recovered in a
  separate update, so there `dhp` is the HP change and shows HP text on every
  client.
- Updates without either option (for example manual sheet edits or third-party
  updates that do not provide deltas) fall back to the local snapshot and show
  only on the initiating client.

`opts.deltas` must always win over `dhp`.

The module targets the fork as of **dnd5e 2.4.41** (manifest minimum 2.4.4).

## Dev Commands

Run `npm ci` once to install the development tooling (ESLint, Prettier).

```bash
make lint        # Lint JS files with ESLint
make format      # Format JS/JSON/workflow files with Prettier
make format-check # Check formatting without writing
make test        # Run unit tests (node --test, no Foundry required)
make check       # Lint + format-check + tests
make compress    # Create module.zip
make install     # Compress + install to FoundryVTT Data/modules/
make release     # Tag the current commit from module.json and push it (CI publishes the release)
make clean       # Remove module.zip
```

## Structure

- `bettercombatdamage/module.json` - Module manifest, defines entry point at `./scripts/bettercombatdamage.js`
- `bettercombatdamage/scripts/bettercombatdamage.js` - Main module (hooks: init, preUpdateActor, updateActor)
- `bettercombatdamage/scripts/settings.js` - Client settings table, registered via `BCDSettings`
- `bettercombatdamage/scripts/utils.js` - `RESOURCES` table plus `ActorUtils` helpers
- `test/utils.test.mjs` - Unit tests for the pure helpers
- `test/module.test.mjs` - Hook lifecycle tests with Foundry globals stubbed
- `.github/workflows/ci.yml` - CI on branches/PRs: lint, test, package
- `.github/workflows/release.yml` - Release on `v*` tags: lint, test, package, publish
- `CHANGELOG.md` - User-facing Keep a Changelog history
- `package.json` / `package-lock.json` - Development tooling (ESLint, Prettier, `node --test`)
- `eslint.config.js` - Flat ESLint config
- `.prettierrc.json` - Prettier formatting config

## Requirements

- FoundryVTT 10.303+
- Sieg5e system (dnd5e 2.4.x fork, verified against 2.4.41)
- Dependencies (installed separately): color-picker, lib-wrapper

## CI and releases

- CI runs `make lint`, `make format-check`, `make test` and `make compress` on
  pushes to `master` and on pull requests.
- Releases are automated: pushing a **`v*` tag** (e.g. `v1.4.1`) runs the release
  workflow, which fails if `bettercombatdamage/module.json` version does not match
  the tag (tag without the leading `v`). It then lints, tests, packages
  `module.zip`, writes a release copy of the manifest with tag-specific
  `download`/`manifest` URLs, and publishes the GitHub release with both files.
- Both workflows install dependencies with `npm ci` and expect `make` targets
  from the repository root.
- Lint/format tooling is declared in `package.json` (`eslint`, `@eslint/js`,
  `globals`, `prettier`); `node_modules/` is ignored by `.gitignore`.

## Notes

- Tests use `node --test` and need no Foundry globals.
- Settings are client-scoped.
- Uses lib-wrapper to override `_displayScrollingDamage` with a no-op. This is
  unconditional and intentional: when the module is disabled (or in "Combat"
  mode outside combat) no scrolling damage text is shown at all, because the
  module is the sole provider.
- Resource display order is the `RESOURCES` table order: AHP -> THP -> HP -> FP.
  Add a resource by adding one entry there plus its settings.
- Text size is configurable: `scrollTextSizeMode` (Fixed/Dynamic), with
  `scrollTextFixedSize` (default 48), and in Dynamic mode `scrollTextMinSize`,
  `scrollTextMaxSize` and the `scrollTextMaxDamage` threshold. Fixed mode keeps
  split pool texts consistent. Tokens that are not visible or not renderable are
  skipped, as the system does.
