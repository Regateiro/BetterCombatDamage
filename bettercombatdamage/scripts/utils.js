/**
 * Description of every resource the module can display scrolling text for.
 *
 * The array order is the display order: AHP -> THP -> HP -> FP.
 * Staggering uses this order, so keep it stable.
 *
 * Each entry provides:
 * - `key`     Key used in the delta objects and in the pre-update snapshots.
 * - `path`    Dot-notation path of the field inside an actor update payload.
 * - `read`    Reads the current (pre-update) value from `actor.system`.
 * - `enabled` Whether the user's settings allow this resource to be displayed.
 * - `color`   Resolves the text color for a given signed delta.
 *
 * Adding a resource only requires a new entry here (plus its settings in
 * settings.js); capture, delta computation and display all derive from this table.
 */
export const RESOURCES = Object.freeze([
	{
		key: "ahp",
		path: "system.attributes.hp.armor",
		read: (system) => system.attributes?.hp?.armor,
		enabled: (settings) => settings.hitPointsEnabled,
		color: (settings) => settings.armorMasteryPointsColor,
	},
	{
		key: "thp",
		path: "system.attributes.hp.temp",
		read: (system) => system.attributes?.hp?.temp,
		enabled: (settings) => settings.hitPointsEnabled,
		color: (settings) => settings.tempHitPointsColor,
	},
	{
		key: "hp",
		path: "system.attributes.hp.value",
		read: (system) => system.attributes?.hp?.value,
		enabled: (settings) => settings.hitPointsEnabled,
		color: (settings, delta) => (delta < 0 ? settings.hitPointsDamageColor : settings.hitPointsHealingColor),
	},
	{
		key: "fp",
		path: "system.resources.legres.value",
		read: (system) => system.resources?.legres?.value,
		enabled: (settings) => settings.legendaryResistanceEnabled,
		color: (settings) => settings.legendaryResistanceColor,
	},
]);

/**
 * Is a delta a real change that should be displayed?
 * @param {number|undefined} delta
 * @returns {boolean}
 */
export function isDisplayable(delta) {
	return Number.isFinite(delta) && delta !== 0;
}

/** Font size used when the fixed size setting is missing or invalid. */
export const DEFAULT_FONT_SIZE = 48;

/** Absolute bounds accepted for any text size, guarding against bad stored values. */
const MIN_ALLOWED_FONT_SIZE = 1;
const MAX_ALLOWED_FONT_SIZE = 200;

/**
 * Clamp a configured size to a usable pixel value.
 * @param {*} value - Configured size.
 * @param {number} fallback - Value used when the setting is not finite.
 * @returns {number} The clamped size.
 */
function clampFontSize(value, fallback) {
	const size = Number(value);
	if (!Number.isFinite(size)) {
		return fallback;
	}
	return Math.min(Math.max(size, MIN_ALLOWED_FONT_SIZE), MAX_ALLOWED_FONT_SIZE);
}

/**
 * Resolve the font size for a scrolling text.
 *
 * Fixed mode returns one size for every number. Dynamic mode scales between the
 * configured minimum and maximum, reaching the maximum once the displayed change
 * reaches `maxDamage`.
 * @param {number} diff - The signed change being displayed.
 * @param {object} [config]
 * @param {boolean} [config.dynamic=false] - Use damage-based scaling.
 * @param {number} [config.fixedSize=48] - Size in fixed mode.
 * @param {number} [config.minSize=16] - Size at the smallest change in dynamic mode.
 * @param {number} [config.maxSize=48] - Size at `maxDamage` in dynamic mode.
 * @param {number} [config.maxDamage=50] - Change needed to reach `maxSize`.
 * @returns {number} Font size in pixels.
 */
export function fontSizeFor(
	diff,
	{ dynamic = false, fixedSize = DEFAULT_FONT_SIZE, minSize = 16, maxSize = 48, maxDamage = 50 } = {},
) {
	if (!dynamic) {
		return clampFontSize(fixedSize, DEFAULT_FONT_SIZE);
	}

	let min = clampFontSize(minSize, 16);
	let max = clampFontSize(maxSize, 48);
	if (min > max) {
		[min, max] = [max, min];
	}

	const threshold = Math.max(1, Number(maxDamage) || 1);
	const pct = Math.min(Math.abs(Number(diff) || 0) / threshold, 1);
	return min + (max - min) * pct;
}

/**
 * Build the scrolling text style.
 * Kept as a function so the module can be imported without Foundry globals present.
 * @param {string} fill - CSS color string for the text fill.
 * @param {number} fontSize - Text size in pixels.
 * @returns {object} Options for `canvas.interface.createScrollingText`.
 */
function scrollingTextStyle(fill, fontSize) {
	return {
		anchor: CONST.TEXT_ANCHOR_POINTS.TOP,
		fontSize,
		fill,
		stroke: 0x000000,
		strokeThickness: 4,
		jitter: 0.25,
	};
}

/**
 * Static utility class for actor-related operations during combat.
 */
export class ActorUtils {
	// Storage for pre-update values captured by capturePreUpdateValues().
	// Keyed by actor.id so concurrent updates on different actors don't interfere.
	/** @type {Map<string, {hp?: number, ahp?: number, thp?: number, fp?: number}>} */
	static _preUpdateValues = new Map();

	/**
	 * Display scrolling text above an actor's tokens.
	 * @param {object} actor - The actor document.
	 * @param {number} diff - The signed value to display (e.g. -12, +5).
	 * @param {object} [options]
	 * @param {string} options.color - CSS color string for the text fill.
	 * @param {number} [options.delay=0] - Milliseconds to delay before rendering.
	 * @param {number} [options.fontSize=48] - Text size in pixels.
	 */
	static displayScrollingText(actor, diff, { color, delay = 0, fontSize = DEFAULT_FONT_SIZE } = {}) {
		// If the actor doesn't exist or the difference is 0, don't render
		if (!actor || diff === 0) {
			return;
		}

		// Get the active tokens to render on top of
		const tokens = actor.getActiveTokens(true);
		for (const t of tokens) {
			// Skip tokens the user cannot see, as the game system does for its own text
			if (!t.visible || !t.renderable) {
				continue;
			}

			// Render the difference on top of the active tokens after a set delay
			setTimeout(
				() =>
					canvas.interface.createScrollingText(
						t.center,
						diff.signedString(),
						scrollingTextStyle(color, fontSize),
					),
				delay,
			);
		}
	}

	/**
	 * Read a value from a nested object using a dot-notation path.
	 * A literal key matching the whole path takes precedence, so payloads that use
	 * flat update keys (e.g. `{"system.attributes.hp.value": 10}`) are read directly.
	 * @param {object} data - The data object to traverse.
	 * @param {string} path - Dot-notation path, e.g. "system.attributes.hp.value".
	 * @returns {*|undefined} The value at the path, or undefined if not found.
	 */
	static getDataValue(data, path) {
		if (data[path] !== undefined && data[path] !== null) {
			return data[path];
		}

		const parts = path.split(".");
		let current = data;
		for (const part of parts) {
			if (current === undefined || current === null || typeof current !== "object") {
				return undefined;
			}
			current = current[part];
		}
		return current;
	}

	/**
	 * Snapshot an actor's current resource values before an update.
	 * Only stores values for the resources that the update payload actually touches;
	 * a payload that touches none of them leaves no snapshot behind (and removes any
	 * snapshot left over for the actor).
	 * @param {object} actor - The actor being updated.
	 * @param {object} data - The update payload (delta object).
	 */
	static capturePreUpdateValues(actor, data) {
		const system = actor.system ?? {};
		const snapshot = {};

		for (const { key, path, read } of RESOURCES) {
			if (ActorUtils.getDataValue(data, path) === undefined) {
				continue;
			}
			snapshot[key] = read(system) ?? 0;
		}

		// Nothing to diff against: don't keep an empty entry around
		if (Object.keys(snapshot).length === 0) {
			ActorUtils._preUpdateValues.delete(actor.id);
			return;
		}

		ActorUtils._preUpdateValues.set(actor.id, snapshot);
	}

	/**
	 * Read and clear the snapshot captured for an actor.
	 * Always call this, even when the deltas came from the update options, so a
	 * snapshot can never outlive the update it was captured for.
	 * @param {object} actor - The actor that was updated.
	 * @returns {{hp?: number, ahp?: number, thp?: number, fp?: number}|undefined}
	 */
	static consumePreUpdateValues(actor) {
		if (!actor?.id) {
			return undefined;
		}

		const stored = ActorUtils._preUpdateValues.get(actor.id);
		ActorUtils._preUpdateValues.delete(actor.id);
		return stored;
	}

	/**
	 * Compute deltas for every resource by comparing the update payload against a
	 * snapshot captured by capturePreUpdateValues().
	 * @param {{hp?: number, ahp?: number, thp?: number, fp?: number}|undefined} stored - The snapshot.
	 * @param {object} data - The update payload (delta object).
	 * @returns {{hp?: number, ahp?: number, thp?: number, fp?: number}|null}
	 */
	static computeDeltas(stored, data) {
		if (!stored) {
			return null;
		}

		const deltas = {};
		for (const { key, path } of RESOURCES) {
			const next = ActorUtils.getDataValue(data, path);
			const previous = stored[key];
			deltas[key] = Number.isFinite(next) && Number.isFinite(previous) ? next - previous : undefined;
		}
		return deltas;
	}

	/**
	 * Check whether a deltas object has any displayable values.
	 * @param {{hp?: number, ahp?: number, thp?: number, fp?: number}|null} deltas
	 * @returns {boolean}
	 */
	static hasAnyDelta(deltas) {
		return RESOURCES.some(({ key }) => isDisplayable(deltas?.[key]));
	}
}
