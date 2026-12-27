# Better Combat Damage

A [FoundryVTT](https://foundryvtt.com/) module for **Sieg5e** (a modified D&D 5e system) that enhances the display of combat damage and resource changes as scrolling text on the canvas.

## Features

- **Colored scrolling text** for changes to HP, Temp HP, Armor Mastery Points and Fortitude Points (Legendary Resistance)
- **Separate colors** for damage (default red) and healing (default green)
- **Customizable colors** per resource type via a color picker UI
- **Staggered display** — each value appears sequentially (750ms apart) to prevent overlap
- **Sized to the hit** — the text grows with the share of the actor's maximum hit points that changed
- **Always on or combat only** — choose whether the text is limited to active combat
- **Replaces Foundry's default** scrolling damage entirely: the module is the single provider of damage scrolling text, so when it is disabled no scrolling damage text is shown at all
- **Per-user settings** — each player configures their own colors, toggles and text size
- **Configurable text size** — a fixed size (default 48 px) or dynamic scaling between a minimum and maximum, reached at a configurable damage threshold

## Installation

### FoundryVTT Module Manager (Recommended)

1. Open FoundryVTT and navigate to **Add-on Modules**
2. Click **Install Module**
3. Paste the manifest URL:
   ```
   https://github.com/Regateiro/BetterCombatDamage/releases/latest/download/module.json
   ```

### Manual Install

1. Download the latest `module.zip` from the [releases page](https://github.com/Regateiro/BetterCombatDamage/releases)
2. Extract to `FoundryVTT/Data/modules/bettercombatdamage/`

### Requirements

| | Min | Verified |
|---|---|---|
| **FoundryVTT** | 10.303 | 10.303 |
| **dnd5e system** | 2.4.4 | 2.4.41 |
| **Sieg5e system** | 2.4.4 | 2.4.41 |

> **Note:** this module is built and tested against the **Sieg5e** fork, which adds
> multi-layer damage absorption. It relies on two fields that the fork introduces
> or redefines:
> - `system.attributes.hp.armor` / `hp.armormax` — Armor Mastery HP, absorbed before regular HP
> - `system.resources.legres` — Fortitude Points, spent once HP drops below a threshold
>
> On vanilla dnd5e the Armor Mastery text never appears (the field does not exist) and
> `legres` is the ordinary legendary resistance pool.

### Dependencies (must be installed separately)

| Module ID | Purpose |
|---|---|
| `lib-wrapper` | Override Foundry's default `_displayScrollingDamage` |
| `color-picker` | Color picker UI for settings |

## Usage

Once installed and enabled, the module shows scrolling text when a token takes damage, receives healing, gains/loses temp HP or armor mastery points, or spends/regains fortitude points.

By default the text is **always** shown. Set *Enable Damage Scrolling Text* to **Combat Only** to limit it to active combat, or to **Disabled** to turn it off. Note that *Disabled* means **no** scrolling damage text at all — the default text stays suppressed (see *Behaviour notes* below).

### Settings

All settings are **per-user** and found under **Configure Settings > Module Settings > Better Combat Damage**.

#### Toggles

| Setting | Default | Description |
|---|---|---|
| Enable Damage Scrolling Text | Always Enabled | `Always Enabled`, `Combat Only` or `Disabled` |
| Hit Points | On | Show/hide HP, AHP, and THP changes |
| Legendary Resistance | On | Show/hide fortitude point (Fp) changes |

#### Text size

| Setting | Default | Description |
|---|---|---|
| Damage Text Size | Fixed | `Fixed` uses one size for every number; `Dynamic` scales with the change |
| Fixed Text Size (px) | 48 | Size used in `Fixed` mode |
| Dynamic Minimum Size (px) | 28 | Smallest size in `Dynamic` mode |
| Dynamic Maximum Size (px) | 48 | Largest size in `Dynamic` mode |
| Damage for Maximum Size | 50 | Change needed for `Dynamic` mode to reach the maximum size |

#### Colors

| Setting | Default | Description |
|---|---|---|
| Hit Points Damage Text Color | `#FF0000FF` (red) | Color for HP damage |
| Hit Points Healing Text Color | `#00FF00FF` (green) | Color for HP healing |
| Temporary Hit Points Text Color | `#00FFFFFF` (cyan) | Color for temp HP changes |
| Armor Mastery Points Text Color | `#888888FF` (gray) | Color for armor mastery changes |
| Legendary Resistance Text Color | `#FFB300FF` (amber) | Color for fortitude point changes |

All colors use the `#RRGGBBAA` format; the color picker exposes the alpha channel.

## Development

### Project Structure

```
Makefile                       # lint / test / compress / install targets
package.json                   # Development tooling only (ES module type for node --test)
.github/workflows/ci.yml       # CI: lint, test, package
.github/workflows/release.yml  # Release on v* tags
CHANGELOG.md                   # Version history
bettercombatdamage/
  module.json                  # Module manifest
  scripts/
    bettercombatdamage.js      # Entry point: hooks (init, preUpdateActor, updateActor)
    settings.js                # Client settings via BCDSettings singleton
    utils.js                   # RESOURCES table and ActorUtils helpers
test/
  utils.test.mjs               # Unit tests (node:test), no Foundry required
  module.test.mjs              # Hook lifecycle tests against stubbed Foundry globals
```

### Commands

Run `npm ci` once to install the development tooling (ESLint, Prettier).

```bash
make lint         # Lint JS files with ESLint
make format       # Format JS/JSON/workflow files with Prettier
make format-check # Check formatting without writing
make test         # Run the unit tests with node:test
make check        # Lint + format-check + tests
make compress     # Create module.zip for distribution
make install      # Compress + install to local FoundryVTT Data/modules/
make clean        # Remove module.zip
```

`INSTALL_PATH` can be overridden without editing the Makefile, e.g.
`make install INSTALL_PATH=/path/to/FoundryVTT/Data/modules/bettercombatdamage`.

CI (`.github/workflows/ci.yml`) runs `make lint`, `make format-check`, `make test` and
`make compress` on every push to `master` and on every pull request.

Releases are automated by `.github/workflows/release.yml`: push a `v*` tag whose
version matches `bettercombatdamage/module.json` (e.g. `v1.4.1`), and the workflow
lints, tests, packages `module.zip`, rewrites the release manifest and publishes the
GitHub release with both files attached.

### Architecture

The module entry point (`bettercombatdamage.js`) registers three hooks:

1. **`init`** — Registers all settings via `BCDSettings.init()` and uses `libWrapper` to override `_displayScrollingDamage` with a no-op, disabling Foundry's default scrolling text.

2. **`preUpdateActor`** — Calls `ActorUtils.capturePreUpdateValues(actor, data)` to snapshot only the resources the update payload touches (HP, THP, AHP and/or FP) into a static `Map` before the update is applied. This hook only fires **on the client that initiated the update**, and only when the module is active, so the snapshot is a fallback rather than the primary source of deltas.

3. **`updateActor`** — Prefers `opts.deltas`, the signed before/after values the updated Sieg5e system attaches to `applyDamage`, temporary HP updates, rests (`_rest`), critical death-save revival and advancement completion. In particular, rests now broadcast HP/AHP recovery and the long-rest THP reset so every client displays them. If `deltas` is absent, the module uses `opts.dhp`, which is the HP change reported by short-rest hit-die rolls (`rollHitDie`); for `applyDamage`, `dhp` is the pre-absorption/pre-clamp amount and is never used because `deltas` is always present. Updates that carry neither (for example manual sheet edits or third-party updates without deltas) fall back to `ActorUtils.computeDeltas(stored, data)` using the local snapshot. The snapshot is always consumed, then each changed resource is displayed with a 750ms stagger and the configured text size.

All resource logic lives in `RESOURCES` (`utils.js`), a table describing every displayable resource: its update path, how to read it before the update, the setting that gates it, and how to colour it. Display order is the table order: **AHP → THP → HP → FP**. Adding a resource means adding one entry plus its settings.

`ActorUtils` (`utils.js`):
- `displayScrollingText()` — Renders colored text above active tokens via `canvas.interface.createScrollingText()`
- `capturePreUpdateValues()` — Stores the pre-update value of each resource the payload touches
- `consumePreUpdateValues()` — Reads and clears the stored snapshot
- `computeDeltas()` — Computes diffs from a snapshot and an update payload (pure)
- `hasAnyDelta()` — Checks if any delta is displayable
- `getDataValue()` — Reads nested dot-notation keys, including flat update keys like `"system.attributes.hp.value"`

### Behaviour notes

- **Suppressing the default text is unconditional.** `_displayScrollingDamage` is overridden as soon as the module initializes, regardless of the *Enable Damage Scrolling Text* mode. With the module disabled — or in *Combat Only* mode outside combat — no scrolling damage text is shown at all. This is intentional: the module is the sole provider.
- **Deltas, not raw amounts.** The module displays the actual before/after difference rather than the incoming damage number, so overkill is reported as the HP that was really lost (a 50-damage hit on a 10 HP creature shows `-10`).
- **Every client sees option text.** Deltas come from the update options the system broadcasts (`opts.deltas` for damage, temporary HP, rests, critical death-save revival and advancement completion; `opts.dhp` for hit-die rolls), so the text appears for everyone watching, including rest recovery and long-rest temp HP resets. Updates that carry neither (for example manual sheet edits or third-party updates without deltas) fall back to a local snapshot, which only the client that made the change has.
- **Text size is configurable.** Fixed mode uses one size (default 48 px) for every number, which keeps split pool text consistent. Dynamic mode scales between the configured minimum and maximum and reaches the maximum once the change reaches the configured damage threshold.
- **Hidden tokens are skipped.** No text is drawn for tokens the client cannot see, matching the system's behaviour.

## License

[GNU General Public License v3](LICENSE)
