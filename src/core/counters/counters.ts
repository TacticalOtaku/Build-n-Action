import {
  counterName,
  readCounterDef,
  type BlueprintNode,
  type BlueprintSource,
  type ConditionCheck,
  type CounterDef,
  type CounterReset,
  type CounterScope,
} from "../model/blueprint";
import { asNumber, asRecord, asString } from "../data/data";

/** An actor's counter flags: values by key, shared definitions by name. */
export interface CounterStore {
  values: Readonly<Record<string, number>>;
  defs: Readonly<Record<string, CounterDef>>;
}

export interface CounterLookups {
  /** "My" counter by a formula name (the blueprint's own first, then shared). */
  self(name: string): number;
  /** The target's counter by a formula name; null without a target. */
  target: ((name: string) => number) | null;
  /** A counter of a known kind, mine or the target's. */
  value(name: string, scope: CounterScope, whose: "self" | "target"): number;
}

const EMPTY_STORE: CounterStore = { values: {}, defs: {} };
const TARGET_REF = /@target\.counters\.([\p{L}\p{N}_]+)/gu;
const SELF_REF = /@counters\.([\p{L}\p{N}_]+)/gu;

function counterKey(scope: CounterScope, name: string, blueprintId: string): string {
  return scope === "blueprint" ? `${blueprintId}:${name}` : name;
}

function counterDef(
  store: CounterStore,
  scope: CounterScope,
  name: string,
  blueprint: Pick<BlueprintSource, "counters">,
): CounterDef {
  const key = counterName(name);
  const found =
    scope === "blueprint"
      ? (blueprint.counters ?? []).map((entry) => readCounterDef(entry)).find((entry) => entry.name === key)
      : store.defs[key];
  return found ?? readCounterDef({}, key);
}

function counterValue(
  store: CounterStore,
  scope: CounterScope,
  name: string,
  blueprint: Pick<BlueprintSource, "id" | "counters">,
): number {
  const key = counterName(name);
  return (
    store.values[counterKey(scope, key, blueprint.id)] ?? counterDef(store, scope, key, blueprint).initial
  );
}

function formulaScope(
  store: CounterStore,
  name: string,
  blueprint: Pick<BlueprintSource, "id" | "counters">,
): CounterScope {
  const key = counterName(name);
  const own =
    (blueprint.counters ?? []).some((entry) => counterName(entry.name) === key) ||
    counterKey("blueprint", key, blueprint.id) in store.values;
  return own ? "blueprint" : "actor";
}

function clamp(value: number, def: CounterDef): number {
  const floored = Math.max(def.min, value);
  return def.max === null ? floored : Math.min(def.max, floored);
}

function resetsOn(event: "shortRest" | "longRest" | "turnStart", reset: CounterReset): boolean {
  if (event === "turnStart") return reset === "turnStart";
  if (event === "shortRest") return reset === "shortRest";
  return reset === "shortRest" || reset === "longRest";
}

function nodeCounters(node: BlueprintNode): Readonly<Record<string, unknown>>[] {
  if (node.kind === "result" && node.type === "counter") return [node.data];
  if (node.kind !== "condition") return [];
  const checks = Array.isArray(node.data.checks) ? (node.data.checks as ConditionCheck[]) : [];
  return checks.filter((check) => check.type === "counter").map((check) => check.data);
}

function usedCounters(blueprint: BlueprintSource): { name: string; scope: CounterScope }[] {
  const found = new Map<string, { name: string; scope: CounterScope }>();
  const add = (name: string, scope: CounterScope) => {
    const key = counterName(name);
    if (key && !found.has(`${scope}:${key}`)) found.set(`${scope}:${key}`, { name: key, scope });
  };
  for (const node of blueprint.nodes) {
    for (const data of nodeCounters(node)) {
      if (asString(data.who ?? data.whose, "self") === "self")
        add(asString(data.name), asString(data.scope) === "blueprint" ? "blueprint" : "actor");
    }
  }
  const text = JSON.stringify(blueprint.nodes.map((node) => node.data));
  for (const match of text.matchAll(/(?<!target\.)@counters\.([\p{L}\p{N}_]+)/gu)) {
    const name = counterName(match[1] ?? "");
    add(name, formulaScope(EMPTY_STORE, name, blueprint));
  }
  return [...found.values()];
}

export function readCounterStore(value: unknown): CounterStore {
  const record = asRecord(value);
  const values: Record<string, number> = {};
  for (const [key, entry] of Object.entries(asRecord(record.values))) {
    const number = asNumber(entry);
    if (number !== null) values[key] = number;
  }
  const defs: Record<string, CounterDef> = {};
  for (const [name, entry] of Object.entries(asRecord(record.defs)))
    defs[counterName(name)] = readCounterDef(entry, name);
  return { values, defs };
}

/** Resolve the storage key and definition for a counter operation or reset. */
export function counterTarget(
  store: CounterStore,
  scope: CounterScope,
  rawName: string,
  blueprint: Pick<BlueprintSource, "id" | "counters">,
): { key: string; def: CounterDef } {
  const name = counterName(rawName);
  return {
    key: counterKey(scope, name, blueprint.id),
    def: counterDef(store, scope, name, blueprint),
  };
}

/** Counters a blueprint uses with their resolved values in this store. */
export function blueprintCounterRows(
  store: CounterStore,
  blueprint: BlueprintSource,
): { name: string; scope: CounterScope; value: number }[] {
  return usedCounters(blueprint).map((used) => ({
    ...used,
    value: counterValue(store, used.scope, used.name, blueprint),
  }));
}

/** Counter lookups for one blueprint given the owner's and optional target's counter stores. */
export function buildCounterLookups(
  mine: CounterStore,
  theirs: CounterStore | null,
  blueprint: Pick<BlueprintSource, "id" | "counters">,
  overrides: Readonly<Record<string, number>> = {},
): CounterLookups {
  const own = (name: string, scope: CounterScope) =>
    overrides[`${scope}:${name}`] ?? counterValue(mine, scope, name, blueprint);
  return {
    self: (name) => own(name, formulaScope(mine, name, blueprint)),
    target: theirs
      ? (name) => counterValue(theirs, formulaScope(theirs, name, blueprint), name, blueprint)
      : null,
    value: (name, scope, whose) =>
      whose === "target" ? (theirs ? counterValue(theirs, scope, name, blueprint) : 0) : own(name, scope),
  };
}

/** The value after an action ("add", "subtract", "set", "reset"), rounded down to whole numbers and kept within limits. */
export function nextCounterValue(current: number, action: string, amount: number, def: CounterDef): number {
  const step = Math.trunc(amount);
  switch (action) {
    case "add":
      return clamp(current + step, def);
    case "subtract":
      return clamp(current - step, def);
    case "set":
      return clamp(step, def);
    default:
      return clamp(def.initial, def);
  }
}

/** The values an event resets, by key: shared counters of the actor and those of its blueprints. */
export function counterResets(
  store: CounterStore,
  blueprints: readonly Pick<BlueprintSource, "id" | "counters">[],
  event: "shortRest" | "longRest" | "turnStart",
): Record<string, number> {
  const resets: Record<string, number> = {};
  for (const def of Object.values(store.defs)) {
    if (resetsOn(event, def.reset)) resets[counterKey("actor", def.name, "")] = clamp(def.initial, def);
  }
  for (const blueprint of blueprints) {
    for (const def of (blueprint.counters ?? []).map((entry) => readCounterDef(entry))) {
      if (resetsOn(event, def.reset))
        resets[counterKey("blueprint", def.name, blueprint.id)] = clamp(def.initial, def);
    }
  }
  return resets;
}

/** Replace @target.counters.<name> and @counters.<name> with numbers; the target's are 0 without a target. */
export function substituteCounters(
  text: string,
  self: (name: string) => number,
  target: ((name: string) => number) | null,
): string {
  if (!text.includes("counters.")) return text;
  return text
    .replace(TARGET_REF, (_match, name: string) => String(target ? target(counterName(name)) : 0))
    .replace(SELF_REF, (_match, name: string) => String(self(counterName(name))));
}
