import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import { ActorUtils, RESOURCES, fontSizeFor, isDisplayable } from "../bettercombatdamage/scripts/utils.js";

/** A fake settings object, mirroring the real BCDSettings getters. */
const SETTINGS = {
	scrollTextEnabled: "Enabled",
	hitPointsEnabled: true,
	hitPointsDamageColor: "#FF0000FF",
	hitPointsHealingColor: "#00FF00FF",
	tempHitPointsColor: "#00FFFFFF",
	armorMasteryPointsColor: "#888888FF",
	legendaryResistanceEnabled: true,
	legendaryResistanceColor: "#FFB300FF",
};

/** A fake actor in the shape the module reads from. */
function makeActor(id, { armor = 0, temp = 0, value = 0, legres = 0 } = {}) {
	return { id, system: { attributes: { hp: { armor, temp, value } }, resources: { legres: { value: legres } } } };
}

/**
 * The update payload produced by the game system when damage is applied,
 * as seen by the updateActor hook.
 */
const DAMAGE_PAYLOAD = {
	"system.attributes.hp.armor": 3,
	"system.attributes.hp.temp": 0,
	"system.attributes.hp.value": 10,
	"system.resources.legres.value": 2,
};

/** Read the delta the module would display for a given payload. */
function deltasFor(actor, payload) {
	ActorUtils.capturePreUpdateValues(actor, payload);
	const stored = ActorUtils.consumePreUpdateValues(actor);
	return ActorUtils.computeDeltas(stored, payload);
}

describe("RESOURCES", () => {
	it("keeps the documented display order", () => {
		assert.deepEqual(
			RESOURCES.map((resource) => resource.key),
			["ahp", "thp", "hp", "fp"],
		);
	});

	it("gates the fortitude point pool separately from hit points", () => {
		const byKey = Object.fromEntries(RESOURCES.map((resource) => [resource.key, resource]));
		const settings = { ...SETTINGS, hitPointsEnabled: false, legendaryResistanceEnabled: true };

		assert.equal(byKey.ahp.enabled(settings), false);
		assert.equal(byKey.thp.enabled(settings), false);
		assert.equal(byKey.hp.enabled(settings), false);
		assert.equal(byKey.fp.enabled(settings), true);
	});

	it("picks the HP color by sign and the others by resource", () => {
		const byKey = Object.fromEntries(RESOURCES.map((resource) => [resource.key, resource]));

		assert.equal(byKey.hp.color(SETTINGS, -4), SETTINGS.hitPointsDamageColor);
		assert.equal(byKey.hp.color(SETTINGS, 4), SETTINGS.hitPointsHealingColor);
		assert.equal(byKey.ahp.color(SETTINGS, -4), SETTINGS.armorMasteryPointsColor);
		assert.equal(byKey.thp.color(SETTINGS, -4), SETTINGS.tempHitPointsColor);
		assert.equal(byKey.fp.color(SETTINGS, -4), SETTINGS.legendaryResistanceColor);
	});
});

describe("isDisplayable", () => {
	it("rejects absent, non-numeric and zero deltas", () => {
		assert.equal(isDisplayable(undefined), false);
		assert.equal(isDisplayable(null), false);
		assert.equal(isDisplayable(Number.NaN), false);
		assert.equal(isDisplayable(Infinity), false);
		assert.equal(isDisplayable(0), false);
	});

	it("accepts non-zero numeric deltas", () => {
		assert.equal(isDisplayable(-1), true);
		assert.equal(isDisplayable(1), true);
	});
});

describe("ActorUtils.getDataValue", () => {
	it("reads a flat update key", () => {
		assert.equal(ActorUtils.getDataValue({ "system.attributes.hp.value": 10 }, "system.attributes.hp.value"), 10);
	});

	it("reads a nested path", () => {
		assert.equal(
			ActorUtils.getDataValue({ system: { attributes: { hp: { value: 7 } } } }, "system.attributes.hp.value"),
			7,
		);
	});

	it("returns undefined for a missing path or a non-object intermediate", () => {
		assert.equal(ActorUtils.getDataValue({}, "system.attributes.hp.value"), undefined);
		assert.equal(
			ActorUtils.getDataValue({ system: { attributes: { hp: 4 } } }, "system.attributes.hp.value"),
			undefined,
		);
	});

	it("returns null when the leaf is explicitly null", () => {
		assert.equal(
			ActorUtils.getDataValue({ system: { attributes: { hp: { value: null } } } }, "system.attributes.hp.value"),
			null,
		);
	});
});

describe("ActorUtils.capturePreUpdateValues + computeDeltas", () => {
	beforeEach(() => {
		ActorUtils._preUpdateValues.clear();
	});

	it("computes a signed delta per affected resource", () => {
		const actor = makeActor("actor-1", { armor: 5, temp: 2, value: 20, legres: 5 });

		assert.deepEqual(deltasFor(actor, DAMAGE_PAYLOAD), { ahp: -2, thp: -2, hp: -10, fp: -3 });
	});

	it("leaves unaffected resources undefined", () => {
		const actor = makeActor("actor-2", { armor: 5, temp: 2, value: 20, legres: 5 });
		const payload = { "system.attributes.hp.value": 15 };

		assert.deepEqual(deltasFor(actor, payload), {
			ahp: undefined,
			thp: undefined,
			hp: -5,
			fp: undefined,
		});
	});

	it("reports healing as a positive delta", () => {
		const actor = makeActor("actor-3", { value: 10 });

		assert.equal(deltasFor(actor, { "system.attributes.hp.value": 18 }).hp, 8);
	});

	it("reports no change when the payload repeats the stored value", () => {
		const actor = makeActor("actor-4", { value: 10 });
		const payload = { "system.attributes.hp.value": 10 };

		assert.equal(deltasFor(actor, payload).hp, 0);
	});

	it("ignores non-numeric payload values", () => {
		const actor = makeActor("actor-5", { value: 10 });
		const payload = { "system.attributes.hp.value": "-=5" };

		assert.equal(deltasFor(actor, payload).hp, undefined);
	});

	it("returns null when no snapshot was captured", () => {
		assert.equal(ActorUtils.computeDeltas(undefined, DAMAGE_PAYLOAD), null);
		assert.equal(ActorUtils.computeDeltas(null, DAMAGE_PAYLOAD), null);
	});

	it("does not keep a snapshot when the payload touches no resource", () => {
		const actor = makeActor("actor-10", { value: 10 });

		ActorUtils.capturePreUpdateValues(actor, { "system.details.xp.value": 250 });
		assert.equal(ActorUtils._preUpdateValues.size, 0, "no snapshot for an unrelated update");
		assert.equal(ActorUtils.consumePreUpdateValues(actor), undefined);

		// A snapshot left over for the actor is removed by an unrelated update too
		ActorUtils.capturePreUpdateValues(actor, { "system.attributes.hp.value": 10 });
		ActorUtils.capturePreUpdateValues(actor, {});
		assert.equal(ActorUtils.consumePreUpdateValues(actor), undefined);
	});

	it("treats a missing resource as zero before the update", () => {
		const actor = { id: "actor-6", system: { attributes: {} } };
		const payload = { "system.attributes.hp.armor": 4 };

		assert.equal(deltasFor(actor, payload).ahp, 4);
	});
});

describe("ActorUtils.consumePreUpdateValues", () => {
	beforeEach(() => {
		ActorUtils._preUpdateValues.clear();
	});

	it("returns the snapshot once and then forgets it", () => {
		const actor = makeActor("actor-7", { value: 10 });
		ActorUtils.capturePreUpdateValues(actor, { "system.attributes.hp.value": 10 });

		assert.deepEqual(ActorUtils.consumePreUpdateValues(actor), { hp: 10 });
		assert.equal(ActorUtils.consumePreUpdateValues(actor), undefined);
		assert.equal(ActorUtils._preUpdateValues.size, 0);
	});

	it("keeps snapshots of different actors apart", () => {
		const first = makeActor("actor-8", { value: 3 });
		const second = makeActor("actor-9", { value: 90 });
		const payload = { "system.attributes.hp.value": 1 };

		ActorUtils.capturePreUpdateValues(first, payload);
		ActorUtils.capturePreUpdateValues(second, payload);

		assert.deepEqual(ActorUtils.consumePreUpdateValues(first), { hp: 3 });
		assert.deepEqual(ActorUtils.consumePreUpdateValues(second), { hp: 90 });
	});

	it("tolerates a missing actor", () => {
		assert.equal(ActorUtils.consumePreUpdateValues(undefined), undefined);
		assert.equal(ActorUtils.consumePreUpdateValues({}), undefined);
	});
});

describe("ActorUtils.hasAnyDelta", () => {
	it("is false for null and for all-zero deltas", () => {
		assert.equal(ActorUtils.hasAnyDelta(null), false);
		assert.equal(ActorUtils.hasAnyDelta({ ahp: 0, thp: 0, hp: 0, fp: 0 }), false);
		assert.equal(ActorUtils.hasAnyDelta({}), false);
	});

	it("is true when any single resource changed", () => {
		assert.equal(ActorUtils.hasAnyDelta({ ahp: 0, thp: 0, hp: 0, fp: -1 }), true);
		assert.equal(ActorUtils.hasAnyDelta({ ahp: 2 }), true);
	});

	it("ignores non-finite values", () => {
		assert.equal(ActorUtils.hasAnyDelta({ hp: Number.NaN }), false);
	});
});

describe("fontSizeFor", () => {
	it("uses 48 px for every change in fixed mode", () => {
		for (const diff of [0, -1, -50, 500]) {
			assert.equal(fontSizeFor(diff), 48);
			assert.equal(fontSizeFor(diff, { dynamic: false, fixedSize: 32 }), 32);
		}
	});

	it("falls back to 48 px when the fixed size is invalid", () => {
		assert.equal(fontSizeFor(-5, { fixedSize: "nonsense" }), 48);
	});

	it("scales between the configured bounds towards the damage threshold", () => {
		const config = { dynamic: true, minSize: 16, maxSize: 48, maxDamage: 100 };
		assert.equal(fontSizeFor(0, config), 16);
		assert.equal(fontSizeFor(-50, config), 32);
		assert.equal(fontSizeFor(100, config), 48);
		assert.equal(fontSizeFor(-500, config), 48, "never exceeds the maximum");
	});

	it("normalises reversed bounds", () => {
		const config = { dynamic: true, minSize: 48, maxSize: 16, maxDamage: 10 };
		assert.equal(fontSizeFor(0, config), 16);
		assert.equal(fontSizeFor(10, config), 48);
	});

	it("treats a zero or invalid threshold as one point of damage", () => {
		const config = { dynamic: true, minSize: 10, maxSize: 20, maxDamage: 0 };
		assert.equal(fontSizeFor(1, config), 20);
		assert.equal(fontSizeFor(1, { ...config, maxDamage: "nonsense" }), 20);
	});

	it("falls back to safe sizes when the bounds are invalid", () => {
		const config = { dynamic: true, minSize: "x", maxSize: "y", maxDamage: 10 };
		assert.equal(fontSizeFor(0, config), 16);
		assert.equal(fontSizeFor(10, config), 48);
	});
});
