import type { BlueprintSource } from "../../core/model/blueprint";
import {
  buildCounterLookups,
  counterResets,
  readCounterStore,
  type CounterLookups,
  type CounterStore,
} from "../../core/counters/counters";
import { MODULE_SCOPE } from "../../core/data/constants";
import { listOf, read } from "../../runtime/facts/read";
import { documentBlueprints, isDocument } from "./documents";

export type { CounterLookups };

export function counterStore(actor: FoundryDocument | null | undefined): CounterStore {
  return readCounterStore(actor ? read(actor, `flags.${MODULE_SCOPE}.counters`) : undefined);
}

/** Every blueprint on an actor's documents: the actor, its items and its effects. */
export function actorBlueprints(actor: FoundryDocument): BlueprintSource[] {
  const documents = [actor, ...listOf(read(actor, "items")), ...listOf(read(actor, "effects"))].filter(
    isDocument,
  );
  return documents.flatMap((document) => documentBlueprints(document).blueprints);
}

/**
 * Counter lookups for one blueprint: "my" counters on `owner`, the target's on `target`. `overrides` (the Test tab)
 * replace my values by "<scope>:<name>".
 */
export function counterLookups(
  owner: FoundryDocument | null,
  target: FoundryDocument | null,
  blueprint: BlueprintSource,
  overrides: Readonly<Record<string, number>> = {},
): CounterLookups {
  return buildCounterLookups(counterStore(owner), target ? counterStore(target) : null, blueprint, overrides);
}

/** Reset the actor's counters that the event resets (GM side, with the triggers). */
export async function resetCounters(
  actor: FoundryDocument,
  event: "shortRest" | "longRest" | "turnStart",
): Promise<void> {
  const resets = counterResets(counterStore(actor), actorBlueprints(actor), event);
  const updates = Object.fromEntries(
    Object.entries(resets).map(([key, value]) => [`flags.${MODULE_SCOPE}.counters.values.${key}`, value]),
  );
  if (Object.keys(updates).length) await actor.update(updates);
}
