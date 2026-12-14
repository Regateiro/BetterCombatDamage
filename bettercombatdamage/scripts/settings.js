/**
 * Canonical module identifier, used for every settings and libWrapper registration.
 */
export const MODULE_ID = "bettercombatdamage";

/**
 * Values of the `scrollTextEnabled` setting.
 *
 * The values are persisted in world/user settings, so they must not change.
 * @readonly
 * @enum {string}
 */
export const ScrollTextMode = Object.freeze({
	ALWAYS: "Enabled",
	COMBAT: "Combat",
	DISABLED: "Disabled",
});

/**
 * Values of the `scrollTextSizeMode` setting.
 *
 * The values are persisted in world/user settings, so they must not change.
 * @readonly
 * @enum {string}
 */
export const ScrollTextSizeMode = Object.freeze({
	FIXED: "Fixed",
	DYNAMIC: "Dynamic",
});

const COLOR_PICKER_OPTIONS = {
	format: "hexa",
	alphaChannel: true,
};

/**
 * Every setting the module registers, in registration (and therefore display) order.
 *
 * - `key`     The setting key, also used as the getter name on `BCDSettings`.
 * - `color`   When true the setting is registered through the ColorPicker module.
 * - `config`  The Foundry setting configuration (scope/config are added globally).
 */
const SETTINGS = [
	{
		key: "scrollTextEnabled",
		config: {
			name: "Enable Damage Scrolling Text",
			hint: "Enables/Disables the scrolling text.",
			type: String,
			choices: {
				[ScrollTextMode.ALWAYS]: "Always Enabled",
				[ScrollTextMode.COMBAT]: "Combat Only",
				[ScrollTextMode.DISABLED]: "Disabled",
			},
			default: ScrollTextMode.ALWAYS,
		},
	},
	{
		key: "scrollTextSizeMode",
		config: {
			name: "Damage Text Size",
			hint: "Fixed uses the same size for every number. Dynamic scales the size with the damage dealt.",
			type: String,
			choices: {
				[ScrollTextSizeMode.FIXED]: "Fixed",
				[ScrollTextSizeMode.DYNAMIC]: "Dynamic",
			},
			default: ScrollTextSizeMode.FIXED,
		},
	},
	{
		key: "scrollTextFixedSize",
		config: {
			name: "Fixed Text Size (px)",
			hint: "Font size used by every scrolling text while the size mode is Fixed.",
			type: Number,
			range: { min: 8, max: 96, step: 1 },
			default: 48,
		},
	},
	{
		key: "scrollTextMinSize",
		config: {
			name: "Dynamic Minimum Size (px)",
			hint: "Smallest font size while the size mode is Dynamic.",
			type: Number,
			range: { min: 8, max: 96, step: 1 },
			default: 28,
		},
	},
	{
		key: "scrollTextMaxSize",
		config: {
			name: "Dynamic Maximum Size (px)",
			hint: "Largest font size while the size mode is Dynamic.",
			type: Number,
			range: { min: 8, max: 96, step: 1 },
			default: 48,
		},
	},
	{
		key: "scrollTextMaxDamage",
		config: {
			name: "Damage for Maximum Size",
			hint: "How much damage (or healing) a single number must show to reach the maximum size.",
			type: Number,
			range: { min: 1, max: 100, step: 1 },
			default: 50,
		},
	},
	{
		key: "hitPointsEnabled",
		config: {
			name: "Hit Points",
			hint: "Enables/Disables the display of the scrolling text for hit points.",
			type: Boolean,
			default: true,
		},
	},
	{
		key: "hitPointsDamageColor",
		color: true,
		config: {
			name: "Hit Points Damage Text Color",
			hint: "Sets the scrolling text color of damage to hit points.",
			default: "#FF0000FF",
		},
	},
	{
		key: "hitPointsHealingColor",
		color: true,
		config: {
			name: "Hit Points Healing Text Color",
			hint: "Sets the scrolling text color of healing to hit points.",
			default: "#00FF00FF",
		},
	},
	{
		key: "tempHitPointsColor",
		color: true,
		config: {
			name: "Temporary Hit Points Text Color",
			hint: "Sets the scrolling text color of temporary hit points.",
			default: "#00FFFFFF",
		},
	},
	{
		key: "armorMasteryPointsColor",
		color: true,
		config: {
			name: "Armor Mastery Points Text Color",
			hint: "Sets the scrolling text color of armor mastery points.",
			default: "#888888FF",
		},
	},
	{
		key: "legendaryResistanceEnabled",
		config: {
			name: "Legendary Resistance",
			hint: "Enables/Disables the display of the scrolling text for the legendary resistance.",
			type: Boolean,
			default: true,
		},
	},
	{
		key: "legendaryResistanceColor",
		color: true,
		config: {
			name: "Legendary Resistance Text Color",
			hint: "Sets the scrolling text color of the legendary resistance.",
			default: "#FFB300FF",
		},
	},
];

/**
 * Class type used to initialize and retrieve settings.
 */
class Settings {
	/**
	 * Register settings.
	 * This should only be called once, at initialization.
	 */
	init() {
		for (const { key, config, color } of SETTINGS) {
			const registration = {
				name: config.name,
				hint: config.hint,
				scope: "client",
				config: true,
				default: config.default,
			};

			// ColorPicker registers its own String type, so only plain settings pass one
			if (!color) {
				registration.type = config.type;
				if (config.choices) {
					registration.choices = config.choices;
				}
				if (config.range) {
					registration.range = config.range;
				}
			}

			if (color) {
				// A fresh options object per call, in case ColorPicker stores or extends it
				ColorPicker.register(MODULE_ID, key, registration, { ...COLOR_PICKER_OPTIONS });
			} else {
				game.settings.register(MODULE_ID, key, registration);
			}
		}
	}

	/**
	 * Read a setting value.
	 * @param {string} key - One of the keys from the SETTINGS table.
	 * @returns {*} The current value for this client.
	 */
	get(key) {
		return game.settings.get(MODULE_ID, key);
	}
}

/**
 * Class instance that can be used to both initialize and retrieve config
 */
export const BCDSettings = new Settings();

// Expose every setting as a property (e.g. `BCDSettings.hitPointsEnabled`)
for (const { key } of SETTINGS) {
	Object.defineProperty(BCDSettings, key, {
		get() {
			return BCDSettings.get(key);
		},
		enumerable: true,
	});
}
