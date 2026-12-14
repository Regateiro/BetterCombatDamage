import { ActorUtils, RESOURCES, fontSizeFor, isDisplayable } from "./utils.js";
import { BCDSettings, MODULE_ID, ScrollTextMode, ScrollTextSizeMode } from "./settings.js";

/** Milliseconds between each displayed resource, so the texts don't overlap. */
const DISPLAY_STAGGER_MS = 750;

/** The default HP scrolling text provided by the game system. */
const SCROLLING_DAMAGE_TARGET = "CONFIG.Actor.documentClass.prototype._displayScrollingDamage";

/**
 * Determines if the module should process updates and show the scrolling text.
 * @returns True if the module is always enabled, or combat-only while combat is active.
 */
function shouldProcessUpdates() {
	const mode = BCDSettings.scrollTextEnabled;
	return mode === ScrollTextMode.ALWAYS
		|| (mode === ScrollTextMode.COMBAT && !!game.combat?.isActive);
}

/**
 * Read the hit point change the game system reports through the update options.
 * `dhp` travels with the update, so it reaches every client and is a better
 * fallback than the local pre-update snapshot.
 *
 * What `dhp` means depends on its producer:
 * - hit-die rolls (`rollHitDie`, used by short rests) pass the HP actually
 *   recovered (capped at the maximum), so it is the net HP change;
 * - `applyDamage` passes `{dhp: -amount, deltas: {thp, hp, fp, ahp}}`, where `dhp`
 *   is the **pre-absorption/pre-clamp** amount. Because `deltas` is always present
 *   there, this fallback is never used for damage;
 * - rests (`_rest`) pass neither `dhp` nor `deltas`: they perform a single
 *   `update(updateData, { isRest: true })`, so rest text comes from the
 *   `preUpdateActor` snapshot instead. A long rest's `updateData` also resets
 *   `hp.temp` and `hp.tempmax` to 0 and may restore armor mastery, so the snapshot
 *   path can yield HP, AHP and a negative THP (the temp HP reset) for the client
 *   that rested.
 *
 * The net per-resource changes live in `opts.deltas` (`deltas.hp` is the real HP
 * change), so callers must always prefer `opts.deltas` over `dhp`; this function
 * is only the fallback.
 *
 * @param {object} opts - The update options passed to the updateActor hook.
 * @returns {{hp: number}|null} A delta object, or null when no usable change was reported.
 */
function deltasFromUpdateOptions(opts) {
	const dhp = Number(opts?.dhp);
	return Number.isFinite(dhp) && dhp !== 0 ? { hp: dhp } : null;
}

/**
 * Snapshot current resource values before an actor update.
 * Only fires on the client that initiated the update, and only when the configured
 * scroll-text mode allows processing.
 */
Hooks.on("preUpdateActor", (actor, data) => {
	// Guard against processing changes outside of combat
	if (!data || !actor?.id || !shouldProcessUpdates()) {
		return true;
	}

	// Capture the actor's values to display future deltas
	ActorUtils.capturePreUpdateValues(actor, data);

	return true;
});

/**
 * After an actor update, display scrolling text for any resource changes.
 * Displays in the order defined by RESOURCES: AHP -> THP -> HP -> FP.
 */
Hooks.on("updateActor", (actor, data, opts) => {
	// Always drop the snapshot, even when the deltas arrive through the update
	// options, so a stale snapshot can never outlive the update it belongs to.
	const stored = ActorUtils.consumePreUpdateValues(actor);

	// Guard against processing changes outside of combat
	if (!shouldProcessUpdates()) {
		return true;
	}

	// Prefer the deltas computed by the game system (available on every client and the
	// net per-resource changes). Then the hit-die HP change it reports through the
	// update options (`dhp`; for damage it is the pre-absorption/pre-clamp amount and
	// is never used because `deltas` is present). Finally diff the update payload
	// against the snapshot captured on this client, the only source for rest recovery.
	const deltas = opts?.deltas ?? deltasFromUpdateOptions(opts) ?? ActorUtils.computeDeltas(stored, data);

	// If there's nothing to display after computing deltas, bail
	if (!ActorUtils.hasAnyDelta(deltas)) {
		return true;
	}

	// Text size is configurable: one fixed size, or scaling with the change.
	const fontSizeOptions = {
		dynamic: BCDSettings.scrollTextSizeMode === ScrollTextSizeMode.DYNAMIC,
		fixedSize: BCDSettings.scrollTextFixedSize,
		minSize: BCDSettings.scrollTextMinSize,
		maxSize: BCDSettings.scrollTextMaxSize,
		maxDamage: BCDSettings.scrollTextMaxDamage,
	};

	// Text display delay backoff
	let backoff = 0;

	for (const resource of RESOURCES) {
		const delta = deltas[resource.key];
		if (!isDisplayable(delta) || !resource.enabled(BCDSettings)) {
			continue;
		}

		ActorUtils.displayScrollingText(actor, delta, {
			color: resource.color(BCDSettings, delta),
			delay: DISPLAY_STAGGER_MS * backoff++,
			fontSize: fontSizeFor(delta, fontSizeOptions),
		});
	}

	return true;
});

/**
 * One-time initialization:
 * - Register module settings
 * - Disable Foundry's default _displayScrollingDamage via libWrapper OVERRIDE
 */
Hooks.once("init", () => {
	// Init the settings
	BCDSettings.init();

	// Disable the normal scrolling text
	disableDefaultScrollingDamage();
});

/**
 * Replace the game system's default HP scrolling text with the module's
 * per-resource display.
 *
 * This is intentional and unconditional: when the module is disabled (or in
 * "Combat" mode outside combat) no scrolling text is shown at all, because the
 * module is meant to be the single provider of damage scrolling text.
 */
function disableDefaultScrollingDamage() {
	if (!game.modules.get("lib-wrapper")?.active || typeof libWrapper === "undefined") {
		console.warn(`${MODULE_ID} | lib-wrapper is not active, the default scrolling text will not be suppressed.`);
		return;
	}

	try {
		libWrapper.register(MODULE_ID, SCROLLING_DAMAGE_TARGET, () => {}, "OVERRIDE");
	} catch (err) {
		console.error(`${MODULE_ID} | Another package already overrides the default scrolling text.`, err);
	}
}
