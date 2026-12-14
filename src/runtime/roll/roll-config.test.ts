import { describe, expect, it } from "vitest";
import {
  applyRollSpec,
  injectTargetData,
  resolvedAdvantageMode,
  resolvedConfigRollMode,
  resolvedSubmittedRollMode,
  rollModeFromRoll,
  workflowAttackRollMode,
  type ProcessConfig,
} from "./roll-config";

function damageConfig(): ProcessConfig {
  return {
    rolls: [
      { parts: ["1d8"], data: { mod: 3 }, options: { types: ["slashing"], properties: ["mgc"] } },
      { parts: ["1d6"], data: { mod: 3 }, options: { types: ["fire", "cold"] } },
    ],
  };
}

describe("roll parts and target data", () => {
  it("appends a part to every roll", () => {
    const config: ProcessConfig = { rolls: [{ parts: ["1d20"] }, {}] };
    applyRollSpec(config, { parts: ["1d4"] });
    expect(config.rolls?.map((roll) => roll.parts)).toEqual([["1d20", "1d4"], ["1d4"]]);
  });

  it("puts the target's roll data on every roll", () => {
    const config: ProcessConfig = { data: {}, rolls: [{ parts: [] }] };
    injectTargetData(config, { ac: 15 });
    expect(config.data?.target).toEqual({ ac: 15 });
    expect(config.rolls?.[0]?.data?.target).toEqual({ ac: 15 });
  });

  it("replaces senses compatibility getters in the target data without touching the actor's data", () => {
    // dnd5e 5.3.3 SensesField._shim: enumerable, non-configurable getters that log a deprecation when read.
    let reads = 0;
    const senses = { ranges: { darkvision: 60 }, units: "ft" };
    Object.defineProperty(senses, "darkvision", { get: () => (reads++, 60), enumerable: true });
    const hp = { value: 7 };
    const token = new (class Token {})();
    const attributes = { senses, hp };
    const data = { attributes, token, list: [1, 2] };
    const config: ProcessConfig = { data: {}, rolls: [{}] };
    injectTargetData(config, data);

    const target = config.rolls?.[0]?.data?.target as typeof data;
    expect(target).toBe(config.data?.target);
    expect(Object.getOwnPropertyDescriptor(target.attributes.senses, "darkvision")).toMatchObject({
      value: 60,
      enumerable: true,
    });
    expect(target.attributes.senses).toEqual({ ranges: { darkvision: 60 }, units: "ft", darkvision: 60 });
    expect(reads).toBe(0);
    expect(Object.getOwnPropertyDescriptor(senses, "darkvision")?.get).toBeTypeOf("function");
    expect(data.attributes).toBe(attributes);
    expect([target.attributes.hp, target.token, target.list]).toEqual([hp, token, data.list]);
    expect(target.token).toBe(token);
  });

  it("passes target data without shims through unchanged, and materializes movement speeds getters", () => {
    const data = { attributes: { senses: { ranges: { darkvision: 60 } } } };
    const config: ProcessConfig = { rolls: [{}] };
    injectTargetData(config, data);
    expect(config.rolls?.[0]?.data?.target).toBe(data);

    let reads = 0;
    const movement = { speeds: { walk: 30 }, units: "ft" };
    Object.defineProperty(movement, "walk", { get: () => (reads++, 30), enumerable: true });
    const moveConfig: ProcessConfig = { rolls: [{}] };
    injectTargetData(moveConfig, { attributes: { movement } });
    const target = moveConfig.rolls?.[0]?.data?.target as {
      attributes: { movement: Record<string, unknown> };
    };
    expect(reads).toBe(0);
    expect(target.attributes.movement).toEqual({ speeds: { walk: 30 }, units: "ft", walk: 30 });
  });
});

describe("critical and fumble ranges", () => {
  it("widens critical and fumble ranges on every roll", () => {
    const config: ProcessConfig = { rolls: [{ options: { criticalSuccess: 19 } }, {}] };
    applyRollSpec(config, { criticalRange: { success: 1, failure: 1, allowFailureBelowOne: false } });
    expect(config.rolls?.map((roll) => roll.options)).toEqual([
      { criticalSuccess: 18, criticalFailure: 2 },
      { criticalSuccess: 19, criticalFailure: 2 },
    ]);
  });

  it("keeps the fumble range at 1 unless allowed to go below", () => {
    const config: ProcessConfig = { rolls: [{}] };
    applyRollSpec(config, { criticalRange: { success: 0, failure: -1, allowFailureBelowOne: false } });
    expect(config.rolls?.[0]?.options?.criticalFailure).toBe(1);
    applyRollSpec(config, { criticalRange: { success: 25, failure: -1, allowFailureBelowOne: true } });
    expect(config.rolls?.[0]?.options).toEqual({ criticalSuccess: 1, criticalFailure: 0 });
  });

  it("lowers a save target and a death save critical threshold", () => {
    const save: ProcessConfig = { target: 15, rolls: [{}] };
    applyRollSpec(save, { saveRange: { target: 2, deathCritical: 0, isDeath: false } });
    expect(save.target).toBe(13);

    const death: ProcessConfig = { target: 10, rolls: [{}] };
    applyRollSpec(death, { saveRange: { target: 1, deathCritical: 2, isDeath: true } });
    expect(death).toEqual({ target: 9, rolls: [{ options: { criticalSuccess: 18 } }] });

    const low: ProcessConfig = { target: 10, rolls: [{}] };
    applyRollSpec(low, { saveRange: { target: -15, deathCritical: 5, isDeath: true } });
    expect(low.target).toBe(15);
  });
});

describe("damage parts", () => {
  it("adds untyped bonuses to the first roll", () => {
    const config = damageConfig();
    applyRollSpec(config, { damageParts: [{ formula: "2", types: [], data: {} }] });
    expect(config.rolls?.[0]?.parts).toEqual(["1d8", "2"]);
  });

  it("adds a typed bonus to a roll of that type, or a new roll", () => {
    const config = damageConfig();
    applyRollSpec(config, {
      damageParts: [
        { formula: "1d4", types: ["cold"], data: {} },
        { formula: "1d4", types: ["radiant"], data: { level: 3 } },
      ],
    });
    expect(config.rolls?.[1]?.parts).toEqual(["1d6", "1d4"]);
    expect(config.rolls?.[2]).toEqual({
      data: { level: 3 },
      parts: ["1d4"],
      options: { properties: ["mgc"], type: "radiant", types: ["radiant"] },
    });
  });

  it("puts a bonus with several types in its own roll", () => {
    const config = damageConfig();
    applyRollSpec(config, { damageParts: [{ formula: "1d6", types: ["fire", "cold"], data: {} }] });
    expect(config.rolls?.[2]?.options).toEqual({
      properties: ["mgc"],
      type: "fire",
      types: ["fire", "cold"],
    });
  });

  it("accumulates and sanitizes critical bonuses", () => {
    const config: ProcessConfig = { rolls: [] };
    applyRollSpec(config, {
      criticalBonuses: [
        { dice: 1, damage: "1d6" },
        { dice: -3, damage: "2" },
      ],
      validateCriticalFormula: (formula) => !formula.includes("?"),
    });
    expect(config.critical).toEqual({ bonusDice: 0, bonusDamage: "1d6 + 2" });
    applyRollSpec(config, {
      criticalBonuses: [{ dice: 0, damage: "??" }],
      validateCriticalFormula: (formula) => !formula.includes("?"),
    });
    expect(config.critical?.bonusDamage).toBe("");
  });
});

describe("advantage and disadvantage", () => {
  it("sets advantage or disadvantage on config and rolls, and resolves 5e mutual cancellation", () => {
    const config: ProcessConfig = { rolls: [{ parts: ["1d20"] }] };
    applyRollSpec(config, { advantageModes: ["advantage"] });
    expect(config).toMatchObject({
      advantage: true,
      disadvantage: false,
      rolls: [{ options: { advantage: true, disadvantage: false, advantageMode: 1 } }],
    });
    expect(resolvedAdvantageMode(config)).toBe("advantage");

    applyRollSpec(config, { advantageModes: ["disadvantage"] });
    expect(config).toMatchObject({
      advantage: true,
      disadvantage: true,
      rolls: [{ options: { advantage: true, disadvantage: true, advantageMode: 0 } }],
    });
    expect(resolvedAdvantageMode(config)).toBe("normal");
    applyRollSpec(config, { advantageModes: ["advantage"] });
    expect(resolvedAdvantageMode(config)).toBe("normal");

    const proneRoll: ProcessConfig = { rolls: [{ parts: ["1d20"], options: { advantageMode: -1 } }] };
    applyRollSpec(proneRoll, { advantageModes: ["advantage"] });
    expect(resolvedAdvantageMode(proneRoll)).toBe("normal");
    expect(proneRoll.rolls?.[0]?.options?.advantageMode).toBe(0);
  });

  it("extracts roll modes from pre-roll configs, submitted rolls, and Midi workflows", () => {
    expect(resolvedConfigRollMode({ advantage: false }, { advantage: true, disadvantage: false })).toBe(
      "advantage",
    );
    expect(resolvedConfigRollMode({ advantage: true }, { disadvantage: true })).toBe("normal");

    expect(resolvedSubmittedRollMode([{ options: { advantageMode: 0 } }], { advantage: true })).toBe(
      "normal",
    );
    expect(resolvedSubmittedRollMode([{ options: { advantageMode: 1 } }], { disadvantage: true })).toBe(
      "advantage",
    );
    expect(resolvedSubmittedRollMode([{ hasAdvantage: false, hasDisadvantage: true }])).toBe("disadvantage");
    expect(rollModeFromRoll({ options: { advantage: true } })).toBe("advantage");
    expect(rollModeFromRoll(null)).toBeNull();

    expect(workflowAttackRollMode({ attackRoll: { options: { advantageMode: -1 } } })).toBe("disadvantage");
    expect(workflowAttackRollMode({ advantage: true }, false)).toBeNull();
    expect(workflowAttackRollMode({ advantage: true, attackTotal: 14 }, false)).toBe("advantage");
    expect(workflowAttackRollMode({ advantage: false, disadvantage: true }, true)).toBe("disadvantage");
  });
});
