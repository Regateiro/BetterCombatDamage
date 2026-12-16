// Integration tests: loads the real entry point with Foundry globals stubbed and
// drives the hook lifecycle. The assertions are sequential by design — later tests
// depend on settings registered by the earlier ones.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

const hooks = { on: {}, once: {} };
const registeredSettings = [];
const colorSettings = [];
const wrappers = [];
const texts = [];
const delays = [];
const store = new Map();

globalThis.Hooks = {
	on: (name, fn) => (hooks.on[name] ??= []).push(fn),
	once: (name, fn) => (hooks.once[name] ??= []).push(fn),
};
globalThis.game = {
	settings: {
		register: (id, key, cfg) => {
			registeredSettings.push({ id, key, cfg });
			store.set(key, cfg.default);
		},
		get: (id, key) => store.get(key),
	},
	modules: { get: (id) => ({ active: id === "lib-wrapper" }) },
	combat: { isActive: false },
};
globalThis.ColorPicker = {
	register: (id, key, cfg, opts) => {
		colorSettings.push({ id, key, cfg, opts });
		// The real ColorPicker.register registers the setting through game.settings
		store.set(key, cfg.default);
	},
};
globalThis.libWrapper = { register: (...args) => wrappers.push(args) };
globalThis.CONST = { TEXT_ANCHOR_POINTS: { TOP: 0 } };
globalThis.canvas = {
	interface: { createScrollingText: (origin, text, options) => texts.push({ text, options }) },
};
Number.prototype.signedString = function signedString() {
	return this > 0 ? `+${this}` : String(this);
};
// Run the delayed text immediately so assertions stay synchronous, recording each delay.
globalThis.setTimeout = (fn, delay) => {
	delays.push(delay);
	fn();
	return 0;
};

const scripts = new URL("../bettercombatdamage/scripts/", import.meta.url);
await import(new URL("bettercombatdamage.js", scripts));
const { BCDSettings, ScrollTextMode, ScrollTextSizeMode } = await import(new URL("settings.js", scripts));
const { ActorUtils } = await import(new URL("utils.js", scripts));

const fire = (name, ...args) => (hooks.on[name] ?? []).forEach((fn) => fn(...args));
const fireOnce = (name, ...args) => (hooks.once[name] ?? []).forEach((fn) => fn(...args));

function makeActor(hp = {}, token = {}) {
	return {
		id: "actor-1",
		system: {
			attributes: { hp: { armor: 5, temp: 2, value: 20, max: 40, ...hp } },
			resources: { legres: { value: 5 } },
		},
		getActiveTokens: () => [{ center: { x: 0, y: 0 }, visible: true, renderable: true, ...token }],
	};
}

/** The payload produced by the system when damage is applied. */
const DAMAGE = {
	"system.attributes.hp.armor": 3,
	"system.attributes.hp.temp": 0,
	"system.attributes.hp.value": 10,
	"system.resources.legres.value": 2,
};

/** The signed deltas the system attaches to damage updates. */
const DAMAGE_DELTAS = { dhp: -30, deltas: { thp: -2, hp: -10, fp: -3, ahp: -2 } };

function reset() {
	texts.length = 0;
	delays.length = 0;
}

describe("module lifecycle", () => {
	it("registers every setting on init", () => {
		fireOnce("init");

		assert.deepEqual(
			registeredSettings.map((s) => s.key),
			[
				"scrollTextEnabled",
				"scrollTextSizeMode",
				"scrollTextFixedSize",
				"scrollTextMinSize",
				"scrollTextMaxSize",
				"scrollTextMaxDamage",
				"hitPointsEnabled",
				"legendaryResistanceEnabled",
			],
		);
		assert.deepEqual(
			colorSettings.map((s) => s.key),
			[
				"hitPointsDamageColor",
				"hitPointsHealingColor",
				"tempHitPointsColor",
				"armorMasteryPointsColor",
				"legendaryResistanceColor",
			],
		);
		assert.equal(
			[...registeredSettings, ...colorSettings].every(
				(s) => s.id === "bettercombatdamage" && s.cfg.scope === "client",
			),
			true,
		);
	});

	it("keeps the persisted mode values stable", () => {
		const choices = registeredSettings[0].cfg.choices;

		assert.deepEqual(choices, { Enabled: "Always Enabled", Combat: "Combat Only", Disabled: "Disabled" });
		assert.equal(registeredSettings[0].cfg.default, ScrollTextMode.ALWAYS);
		assert.equal(ScrollTextMode.ALWAYS, "Enabled");
		assert.equal(ScrollTextMode.COMBAT, "Combat");
		assert.equal(ScrollTextMode.DISABLED, "Disabled");
	});

	it("exposes one getter per setting with the registered default", () => {
		assert.equal(Object.keys(BCDSettings).length, 13);
		assert.equal(BCDSettings.hitPointsEnabled, true);
		assert.equal(BCDSettings.hitPointsDamageColor, "#FF0000FF");
		assert.equal(BCDSettings.tempHitPointsColor, "#00FFFFFF");
		assert.equal(BCDSettings.scrollTextEnabled, ScrollTextMode.ALWAYS);
		assert.equal(BCDSettings.scrollTextSizeMode, ScrollTextSizeMode.FIXED);
		assert.equal(BCDSettings.scrollTextFixedSize, 48);
		assert.equal(BCDSettings.scrollTextMinSize, 28);
		assert.equal(BCDSettings.scrollTextMaxSize, 48);
		assert.equal(BCDSettings.scrollTextMaxDamage, 50);
	});

	it("overrides the default scrolling text without a chain option", () => {
		assert.equal(wrappers.length, 1);
		assert.equal(wrappers[0][0], "bettercombatdamage");
		assert.equal(wrappers[0][1], "CONFIG.Actor.documentClass.prototype._displayScrollingDamage");
		assert.equal(wrappers[0][3], "OVERRIDE");
		assert.equal(wrappers[0].length, 4);
	});

	it("displays system deltas in AHP -> THP -> HP -> FP order with a 750ms stagger", () => {
		reset();
		const actor = makeActor();

		fire("preUpdateActor", actor, DAMAGE);
		assert.equal(ActorUtils._preUpdateValues.size, 1, "snapshot captured on pre-update");

		fire("updateActor", actor, DAMAGE, DAMAGE_DELTAS);

		assert.deepEqual(
			texts.map((t) => t.text),
			["-2", "-2", "-10", "-3"],
		);
		assert.deepEqual(
			texts.map((t) => t.options.fill),
			["#888888FF", "#00FFFFFF", "#FF0000FF", "#FFB300FF"],
		);
		assert.deepEqual(delays, [0, 750, 1500, 2250]);
		assert.equal(ActorUtils._preUpdateValues.size, 0, "snapshot consumed even when deltas are supplied");
	});

	it("falls back to the local snapshot when the update has no deltas", () => {
		reset();
		const actor = makeActor({ value: 10 });
		const payload = { "system.attributes.hp.value": 18 };

		fire("preUpdateActor", actor, payload);
		fire("updateActor", actor, payload, undefined);

		assert.deepEqual(
			texts.map((t) => t.text),
			["+8"],
		);
		assert.equal(texts[0].options.fill, "#00FF00FF", "healing uses the healing color");
	});

	it("uses the snapshot for a rest update that carries no options", () => {
		reset();
		ActorUtils._preUpdateValues.clear();
		// Long rest: a single update with no dhp/deltas that heals to max, restores
		// armor mastery and resets temp HP (and temp max) to 0.
		const actor = makeActor();
		const rest = {
			"system.attributes.hp.value": 40,
			"system.attributes.hp.armor": 10,
			"system.attributes.hp.temp": 0,
			"system.attributes.hp.tempmax": 0,
		};

		fire("preUpdateActor", actor, rest);
		fire("updateActor", actor, rest, undefined);

		assert.deepEqual(
			texts.map((t) => t.text),
			["+5", "-2", "+20"],
			"AHP, reset THP and HP",
		);
		assert.deepEqual(
			texts.map((t) => t.options.fill),
			["#888888FF", "#00FFFFFF", "#00FF00FF"],
		);
		assert.equal(ActorUtils._preUpdateValues.size, 0, "snapshot consumed by the rest update");
	});

	it("falls back to the system's dhp option when no snapshot exists", () => {
		// Simulates a client that did not initiate the update: no preUpdateActor here
		reset();
		const actor = makeActor();

		fire("updateActor", actor, {}, { dhp: -5 });

		assert.deepEqual(
			texts.map((t) => t.text),
			["-5"],
		);
		assert.equal(texts[0].options.fill, "#FF0000FF", "a negative dhp is damage");
	});

	it("shows hit-die healing from dhp on clients that did not initiate the update", () => {
		// rollHitDie passes { dhp } in a separate update with no deltas. This client
		// never saw preUpdateActor, so only the option can provide the recovered HP.
		reset();
		ActorUtils._preUpdateValues.clear();
		const actor = makeActor();

		fire("updateActor", actor, {}, { dhp: 7 });

		assert.deepEqual(
			texts.map((t) => t.text),
			["+7"],
		);
		assert.equal(texts[0].options.fill, "#00FF00FF", "a positive dhp is healing");
	});

	it("prefers system deltas over dhp", () => {
		reset();
		const actor = makeActor();

		fire("preUpdateActor", actor, DAMAGE);
		fire("updateActor", actor, DAMAGE, DAMAGE_DELTAS);

		assert.equal(
			texts.some((t) => t.text === "-30"),
			false,
			"raw dhp of -30 is not displayed",
		);
		assert.equal(texts[2].text, "-10", "the resolved HP delta wins");
	});

	it("always prefers deltas over dhp, even when the HP delta is zero", () => {
		reset();
		const actor = makeActor();

		// dhp is the pre-absorption damage; deltas.hp is the net HP change
		fire("updateActor", actor, {}, { dhp: -30, deltas: { hp: -4 } });
		assert.deepEqual(
			texts.map((t) => t.text),
			["-4"],
		);
		assert.equal(texts[0].options.fill, "#FF0000FF", "a negative net delta is damage");

		reset();
		// A zero net delta still wins: the raw dhp must never be displayed instead
		fire("updateActor", actor, {}, { dhp: -30, deltas: { hp: 0 } });
		assert.equal(texts.length, 0);
	});

	it("uses the fixed size for every text by default", () => {
		reset();
		const actor = makeActor();

		fire("preUpdateActor", actor, DAMAGE);
		fire("updateActor", actor, DAMAGE, DAMAGE_DELTAS);

		assert.equal(texts.length, 4);
		for (const text of texts) {
			assert.equal(text.options.fontSize, 48);
		}
	});

	it("uses the configured fixed size", () => {
		reset();
		store.set("scrollTextFixedSize", 32);
		try {
			fire("updateActor", makeActor(), {}, { dhp: -5 });
			assert.equal(texts[0].options.fontSize, 32);
		} finally {
			store.set("scrollTextFixedSize", 48);
		}
	});

	it("scales between the configured bounds in dynamic mode", () => {
		reset();
		store.set("scrollTextSizeMode", ScrollTextSizeMode.DYNAMIC);
		store.set("scrollTextMinSize", 10);
		store.set("scrollTextMaxSize", 60);
		store.set("scrollTextMaxDamage", 20);
		try {
			const actor = makeActor();

			fire("preUpdateActor", actor, DAMAGE);
			fire("updateActor", actor, DAMAGE, DAMAGE_DELTAS);

			// DAMAGE_DELTAS: AHP -2, THP -2, HP -10, FP -3 against a 20-damage threshold.
			assert.deepEqual(
				texts.map((t) => Math.round(t.options.fontSize * 100) / 100),
				[15, 15, 35, 17.5],
			);
		} finally {
			store.set("scrollTextSizeMode", ScrollTextSizeMode.FIXED);
			store.set("scrollTextMinSize", 16);
			store.set("scrollTextMaxSize", 48);
			store.set("scrollTextMaxDamage", 50);
		}
	});

	it("skips tokens the user cannot see", () => {
		reset();
		const hidden = makeActor({}, { visible: false });
		const unrendered = makeActor({}, { renderable: false });

		fire("updateActor", hidden, {}, { dhp: -5 });
		fire("updateActor", unrendered, {}, { dhp: -5 });

		assert.equal(texts.length, 0);
	});

	it("silences hit points when the hit point setting is off", () => {
		reset();
		store.set("hitPointsEnabled", false);
		const actor = makeActor();

		fire("preUpdateActor", actor, DAMAGE);
		fire("updateActor", actor, DAMAGE, undefined);

		assert.deepEqual(
			texts.map((t) => t.text),
			["-3"],
			"only the fortitude pool remains",
		);
		store.set("hitPointsEnabled", true);
	});

	it("honours the combat-only mode", () => {
		reset();
		store.set("scrollTextEnabled", ScrollTextMode.COMBAT);
		const actor = makeActor();

		fire("preUpdateActor", actor, DAMAGE);
		fire("updateActor", actor, DAMAGE, undefined);
		assert.equal(texts.length, 0, "silent outside combat");
		assert.equal(ActorUtils._preUpdateValues.size, 0, "snapshot dropped even when disabled");

		game.combat.isActive = true;
		fire("preUpdateActor", actor, DAMAGE);
		fire("updateActor", actor, DAMAGE, undefined);
		assert.equal(texts.length, 4, "shows during active combat");

		game.combat.isActive = false;
		store.set("scrollTextEnabled", ScrollTextMode.ALWAYS);
	});

	it("shows nothing in disabled mode", () => {
		reset();
		store.set("scrollTextEnabled", ScrollTextMode.DISABLED);
		const actor = makeActor();

		fire("preUpdateActor", actor, DAMAGE);
		fire("updateActor", actor, DAMAGE, undefined);

		assert.equal(texts.length, 0);
		store.set("scrollTextEnabled", ScrollTextMode.ALWAYS);
	});
});
