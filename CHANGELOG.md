# Changelog

Release notes written for players and GMs. For implementation details, file-level
changes, tests and CI, see [DEV_CHANGELOG.md](DEV_CHANGELOG.md).

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.4.1] - 2026-12-27

### Fixes

- Scrolling hit-point text now appears for every connected player and GM when
  temporary hit points change, a rest restores hit points or Armor Mastery, a
  critical death save revives a character, or level-up increases hit points.
  Previously these updates could appear only for the player who triggered them;
  they now display for everyone when using the updated Sieg5e system.

### Compatibility

- Verified compatibility with dnd5e/Sieg5e 2.4.41.

## [1.4.0] - 2026-12-13

### What's new

- **Configurable text size.** Numbers stay at a fixed 48 px by default (the same
  size as before). Switch to *Dynamic* to scale between a minimum and maximum
  size, reaching the maximum at the amount of damage you configure. Every pool
  shares the same size, so split damage stays consistent.
- **Hit-die healing is visible to everyone.** Healing from spending hit dice now
  appears for every client, not only the one who rolled it.

### Fixes

- Unrelated sheet updates no longer cause stale damage or healing numbers to
  appear on later changes.
- Floating text is skipped for tokens the player cannot see.
- If another module already handles the game system's damage text, this module
  shows a console warning instead of failing.

### Unchanged

- Separate numbers and colors for Armor Mastery, temporary HP, hit points and
  Fortitude Points, the *Always enabled / Combat only / Disabled* mode, and rest
  recovery text were already available in 1.3.5 and behave the same way here.

### Requirements

- Foundry 10.303 and the Sieg5e system (dnd5e 2.4.x).
- The lib-wrapper and color-picker modules, installed separately.

[1.4.1]: https://github.com/Regateiro/BetterCombatDamage/releases/tag/v1.4.1
[1.4.0]: https://github.com/Regateiro/BetterCombatDamage/releases/tag/v1.4.0
