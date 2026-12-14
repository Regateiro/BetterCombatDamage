# Changelog

Release notes written for players and GMs. For implementation details, file-level
changes, tests and CI, see [DEV_CHANGELOG.md](DEV_CHANGELOG.md).

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.4.0] - 2026-12-13

### What's new

- **Configurable text size.** Numbers stay at a fixed 48 px by default (the same
  size as before). Switch to *Dynamic* to scale between a minimum and maximum
  size, reaching the maximum at the amount of damage you configure. Every pool
  shares the same size, so split damage stays consistent.
- **Hit-die healing is visible to everyone.** Healing from spending hit dice now
  appears for every client, not only the one who rolled it.

### Fixes

- Unrelated sheet updates no longer leave an empty snapshot behind, so a later
  update cannot diff against a stale value.
- Floating text is skipped for tokens the client cannot see.
- If another module already replaced the game system's damage text, the module
  logs a warning instead of throwing.

### Unchanged

- Separate numbers and colors for Armor Mastery, temporary HP, hit points and
  Fortitude Points, the *Always enabled / Combat only / Disabled* mode, and rest
  recovery text were already available in 1.3.5 and behave the same way here.

### Requirements

- Foundry 10.303 and the Sieg5e system (dnd5e 2.4.x).
- The `lib-wrapper` and `color-picker` modules, installed separately.

[1.4.0]: https://github.com/Regateiro/BetterCombatDamage/releases/tag/v1.4.0
