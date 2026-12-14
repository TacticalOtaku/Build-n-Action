import { blueprintCounterRows, counterTarget } from "../../core/counters/counters";
import { counterName, type BlueprintSource } from "../../core/model/blueprint";
import { MODULE_SCOPE } from "../../core/data/constants";
import { asRecord } from "../../core/data/data";
import type { CounterRow, CountersHost } from "../../runtime/editor/host-types";
import { counterStore } from "../sync/counters";
import { ownerActor, replacement } from "../sync/documents";
import { performOperations } from "../sync/socket";

/** The values of the counters a blueprint uses, on an actor. */
export function counterRows(actor: FoundryDocument | null, blueprint: BlueprintSource): CounterRow[] {
  return actor ? blueprintCounterRows(counterStore(actor), blueprint) : [];
}

function touchesCounters(changes: unknown): boolean {
  const record = asRecord(changes);
  for (const key of Object.keys(record)) {
    if (
      key.startsWith(`flags.${MODULE_SCOPE}.counters`) ||
      key.startsWith(`flags.${MODULE_SCOPE}.-=counters`)
    )
      return true;
    if (key === `flags.${MODULE_SCOPE}`) {
      const inner = asRecord(record[key]);
      if ("counters" in inner || "-=counters" in inner) return true;
    }
  }
  const scope = asRecord(asRecord(record.flags)[MODULE_SCOPE]);
  return "counters" in scope || "-=counters" in scope;
}

/** The editor's view of counters for a carrier: values on its owner, definitions, resets. */
export function countersHost(carrier: FoundryDocument): CountersHost {
  const owner = () => ownerActor(carrier);
  return {
    rows: (blueprint) => counterRows(owner(), blueprint),
    names: (blueprint) => [
      ...new Set([
        ...Object.keys(counterStore(owner()).defs),
        ...(blueprint.counters ?? []).map((def) => counterName(def.name)),
      ]),
    ],
    reset: async (blueprint, row) => {
      const actor = owner();
      if (!actor) return;
      const { key, def } = counterTarget(counterStore(actor), row.scope, row.name, blueprint);
      await performOperations([
        {
          kind: "counter",
          actor: actor.uuid,
          key,
          action: "reset",
          amount: 0,
          def,
        },
      ]);
    },
    actorDefs: () => {
      const actor = owner();
      return actor ? Object.values(counterStore(actor).defs) : null;
    },
    saveActorDefs: async (defs) => {
      const actor = owner();
      if (!actor) return;
      // Replace the definitions whole, so removed counters go too (v14 operator; "-=defs" is deprecated).
      await actor.update({
        [`flags.${MODULE_SCOPE}.counters.defs`]: replacement(
          Object.fromEntries(defs.map((def) => [def.name, { ...def }])),
        ),
      });
    },
    subscribe: (listener) => {
      const id = Hooks.on("updateActor", (actor: unknown, changes: unknown) => {
        if (actor === owner() && touchesCounters(changes)) listener();
      });
      return () => Hooks.off("updateActor", id);
    },
  };
}
