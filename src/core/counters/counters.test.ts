import { describe, expect, it } from "vitest";
import { createBlueprint } from "../blueprint/factory";
import { counterName } from "../model/blueprint";
import { mapStringsDeep } from "../data/data";
import { makeCondition, makeEdge, makeNode } from "../testing/graph";
import {
  blueprintCounterRows,
  buildCounterLookups,
  counterResets,
  counterTarget,
  nextCounterValue,
  readCounterStore,
  substituteCounters,
} from "./counters";

const rage = { name: "rage", min: 0, max: 3, initial: 0, reset: "longRest" } as const;
const store = readCounterStore({
  values: { rage: 2, "aB3dE5gH7jK9mN1p:hits": 1 },
  defs: { rage },
});
const blueprint = {
  id: "aB3dE5gH7jK9mN1p",
  counters: [{ name: "hits", min: 0, max: null, initial: 0, reset: "turnStart" as const }],
};

describe("counter names and targets", () => {
  it("normalizes names into safe keys", () => {
    expect(counterName("  Ярость ")).toBe("ярость");
    expect(counterName("Curse  stacks.v2")).toBe("curse_stacks_v2");
  });

  it("keys shared counters by name and blueprint counters by blueprint", () => {
    expect(counterTarget(store, "actor", "rage", blueprint)).toEqual({ key: "rage", def: rage });
    expect(counterTarget(store, "blueprint", "hits", blueprint).key).toBe("aB3dE5gH7jK9mN1p:hits");
    expect(counterTarget(store, "actor", "nope", blueprint).def).toEqual({
      name: "nope",
      min: 0,
      max: null,
      initial: 0,
      reset: "manual",
    });
  });
});

describe("counter values and lookups", () => {
  it("reads stored values, else the initial value, else 0, resolving formula scopes", () => {
    const lookups = buildCounterLookups(store, null, blueprint);
    expect(lookups.self("rage")).toBe(2);
    expect(lookups.self("hits")).toBe(1);
    expect(lookups.self("unknown")).toBe(0);
    expect(
      buildCounterLookups(readCounterStore({ defs: { ki: { initial: 4 } } }), null, blueprint).self("ki"),
    ).toBe(4);
  });

  it("adds, subtracts, sets and resets within the limits", () => {
    expect(nextCounterValue(2, "add", 5, rage)).toBe(3);
    expect(nextCounterValue(2, "subtract", 5, rage)).toBe(0);
    expect(nextCounterValue(2, "set", 1, rage)).toBe(1);
    expect(nextCounterValue(2, "reset", 9, rage)).toBe(0);
    expect(nextCounterValue(2, "add", 1.7, { ...rage, max: null })).toBe(3);
  });
});

describe("counter resets", () => {
  it("lists the values a rest or a turn resets, including short-rest counters on long rests", () => {
    const shortStore = readCounterStore({
      defs: { ki: { name: "ki", min: 0, max: 5, initial: 5, reset: "shortRest" } },
    });
    expect(counterResets(shortStore, [blueprint], "shortRest")).toEqual({ ki: 5 });
    expect(counterResets(shortStore, [blueprint], "longRest")).toEqual({ ki: 5 });
    expect(counterResets(store, [blueprint], "shortRest")).toEqual({});
    expect(counterResets(store, [blueprint], "longRest")).toEqual({ rage: 0 });
    expect(counterResets(store, [blueprint], "turnStart")).toEqual({ "aB3dE5gH7jK9mN1p:hits": 0 });
  });

  it("resets only combatEnd counters when combat ends", () => {
    const battleStore = readCounterStore({
      defs: {
        rage,
        combo: { name: "combo", min: 0, max: 5, initial: 0, reset: "combatEnd" },
      },
    });
    const battleBlueprint = {
      id: "BattleBp00000001",
      counters: [{ name: "uses", min: 0, max: 2, initial: 2, reset: "combatEnd" as const }],
    };
    expect(counterResets(battleStore, [blueprint, battleBlueprint], "combatEnd")).toEqual({
      combo: 0,
      "BattleBp00000001:uses": 2,
    });
    expect(counterResets(battleStore, [blueprint, battleBlueprint], "longRest")).toEqual({ rage: 0 });
    expect(counterResets(battleStore, [blueprint, battleBlueprint], "turnStart")).toEqual({
      "aB3dE5gH7jK9mN1p:hits": 0,
    });
  });
});

describe("formulas", () => {
  it("replaces my and the target's counters with numbers", () => {
    const mine = (name: string) => (({ rage: 2, ярость: 3 }) as Record<string, number>)[name] ?? 0;
    expect(substituteCounters("1d6 + @counters.rage + @counters.Ярость", mine, null)).toBe("1d6 + 2 + 3");
    expect(substituteCounters("@target.counters.curse * 2", mine, (name) => (name === "curse" ? 4 : 0))).toBe(
      "4 * 2",
    );
    expect(substituteCounters("@target.counters.curse", mine, null)).toBe("0");
    expect(substituteCounters("@abilities.str.mod", mine, null)).toBe("@abilities.str.mod");
  });

  it("replaces inside nested data", () => {
    expect(
      mapStringsDeep({ a: "@counters.x", b: [{ c: "@counters.x + 1" }], n: 3 }, (text) =>
        text.replace("@counters.x", "7"),
      ),
    ).toEqual({ a: "7", b: [{ c: "7 + 1" }], n: 3 });
  });
});

describe("blueprintCounterRows", () => {
  it("lists counters from nodes and formulas once with their current values", () => {
    const source = createBlueprint({
      id: "aB3dE5gH7jK9mN1p",
      counters: [{ name: "hits", min: 0, max: null, initial: 0, reset: "turnStart" }],
      nodes: [
        makeNode("event", "afterAttack", "ev"),
        makeCondition("if", [
          {
            id: "c1",
            type: "counter",
            data: { name: "Rage", scope: "actor", whose: "self", operator: "GE", value: "1" },
          },
        ]),
        makeNode("result", "counter", "add", {
          name: "hits",
          scope: "blueprint",
          action: "add",
          amount: "1",
          who: "self",
        }),
        makeNode("result", "rollBonus", "bonus", { formula: "@counters.hits + @counters.rage" }),
      ],
      edges: [makeEdge("ev", "hit", "if"), makeEdge("if", "yes", "add")],
    });
    expect(blueprintCounterRows(store, source)).toEqual([
      { name: "rage", scope: "actor", value: 2 },
      { name: "hits", scope: "blueprint", value: 1 },
    ]);
  });
});
