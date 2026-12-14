import type { BlueprintSource } from "../../core/model/blueprint";
import { MODULE_SCOPE } from "../../core/data/constants";
import { asNumber, asRecord, asString } from "../../core/data/data";
import { parseBlueprintUuid } from "../../core/ids/ids";
import type { LimitPeriod } from "../../core/engine/interpreter";
import { validateBlueprintSource } from "../../core/blueprint/validate";
import {
  deleteBlueprint,
  readBlueprints,
  upsertBlueprint,
  type ReadResult,
} from "../../core/storage/repository";
import { isEffectActive } from "../../runtime/facts/facts";
import { read } from "../../runtime/facts/read";
import { limitAvailable, usageKey, type UsageClock } from "../../runtime/play/play";
import type { SourceKind } from "../../runtime/roll/reach";
import type { Rider } from "../../runtime/roll/riders";

/** Where one blueprint taking part in a roll or editor check came from. */
export interface SourceInfo {
  document: FoundryDocument;
  kind: SourceKind;
  blueprint: BlueprintSource;
  owner: FoundryDocument | null;
  origin: FoundryDocument | null;
  carrierItem: FoundryDocument | null;
  /** Set when the blueprint is a rider stored on the roller. */
  rider?: Rider;
}

/**
 * Whether a script on this document may run on this client: no other player can edit it. A player's script would
 * otherwise run with the GM's rights whenever the GM evaluates it (their turn start, an aura on an NPC's roll).
 */
export function trustedScriptCarrier(document: FoundryDocument): boolean {
  return ![...game.users].some(
    (user) => !user.isGM && user.id !== game.user.id && document.testUserPermission?.(user, "OWNER") === true,
  );
}

export type CarrierKind = "actor" | "item" | "effect" | "region" | "template";

const EMPTY: ReadResult = { blueprints: [], issues: [] };

const CARRIERS: Readonly<Record<string, CarrierKind>> = {
  Actor: "actor",
  Item: "item",
  ActiveEffect: "effect",
  Region: "region",
};

export function isDocument(value: unknown): value is FoundryDocument {
  return (
    !!value &&
    typeof value === "object" &&
    typeof read(value, "documentName") === "string" &&
    typeof read(value, "uuid") === "string"
  );
}

/** Whether a value is a document of one of these types (not a type guard, so "false" narrows nothing). */
function isA(value: unknown, ...names: string[]): boolean {
  return isDocument(value) && names.includes(value.documentName);
}

/** A world document by UUID, or null (never throws, never returns compendium index entries). */
export function documentFromUuid(uuid: string): FoundryDocument | null {
  if (!uuid) return null;
  try {
    const found = fromUuidSync(uuid);
    return isDocument(found) ? found : null;
  } catch {
    return null;
  }
}

export function carrierKind(document: FoundryDocument): CarrierKind | null {
  return CARRIERS[document.documentName] ?? null;
}

interface Cached {
  blueprints: unknown;
  result: ReadResult;
}

const cache = new WeakMap<FoundryDocument, Cached>();

/**
 * Blueprints on a document. Foundry replaces flag arrays on update, so the read is redone
 * only when the array changes.
 */
export function documentBlueprints(document: FoundryDocument): ReadResult {
  const carrier = carrierKind(document);
  const scope = read(document, `flags.${MODULE_SCOPE}`);
  if (!carrier || !scope) return EMPTY;
  const blueprints = read(scope, "blueprints");
  const cached = cache.get(document);
  if (cached && cached.blueprints === blueprints) return cached.result;
  const result = readBlueprints(scope);
  cache.set(document, { blueprints, result });
  return result;
}

/** O(1) check before suppression or decoding: whether this carrier stores any raw blueprints. */
export function hasStoredBlueprints(document: FoundryDocument): boolean {
  if (!carrierKind(document)) return false;
  const blueprints = read(document, `flags.${MODULE_SCOPE}.blueprints`);
  return Array.isArray(blueprints)
    ? blueprints.length > 0
    : Boolean(blueprints && typeof blueprints === "object");
}

export interface FoundBlueprint {
  document: FoundryDocument;
  blueprint: BlueprintSource;
}

function findBlueprint(document: FoundryDocument, id: string): FoundBlueprint | null {
  const blueprint = documentBlueprints(document).blueprints.find((entry) => entry.id === id);
  return blueprint ? { document, blueprint } : null;
}

/** Resolve `<parent>.Blueprint.<id>` synchronously. */
export function blueprintFromUuidSync(uuid: string): FoundBlueprint | null {
  const parsed = parseBlueprintUuid(uuid);
  const document = parsed ? documentFromUuid(parsed.parentUuid) : null;
  return parsed && document ? findBlueprint(document, parsed.id) : null;
}

export async function blueprintFromUuid(uuid: string): Promise<FoundBlueprint | null> {
  const parsed = parseBlueprintUuid(uuid);
  if (!parsed) return null;
  const document = await fromUuid(parsed.parentUuid);
  return isDocument(document) ? findBlueprint(document, parsed.id) : null;
}

/** Validate and store a blueprint on a document. */
export async function saveBlueprint(document: FoundryDocument, blueprint: unknown): Promise<BlueprintSource> {
  const result = validateBlueprintSource(blueprint);
  if (!result.ok) {
    const problems = result.issues.map((issue) => `${issue.path || "(root)"}: ${issue.code}`).join(", ");
    throw new Error(`Build-n-Action | the blueprint is not valid (${problems})`);
  }
  await document.update(upsertBlueprint(read(document, `flags.${MODULE_SCOPE}`), result.value));
  return result.value;
}

export async function removeBlueprint(document: FoundryDocument, id: string): Promise<boolean> {
  const found = findBlueprint(document, id);
  if (!found) return false;
  await document.update(deleteBlueprint(read(document, `flags.${MODULE_SCOPE}`), found.blueprint));
  return true;
}

/** Whether a carrier currently does nothing. */
export function isSuppressed(document: FoundryDocument): boolean {
  switch (document.documentName) {
    case "ActiveEffect":
      return !isEffectActive(document);
    case "MeasuredTemplate":
      return read(document, "hidden") === true;
    case "Item": {
      const actor = document.parent;
      if (!actor) return false;
      if (read(actor, "type") === "vehicle") {
        const system = asRecord(read(document, "system"));
        return "crewed" in system && system.crewed !== true;
      }
      return read(document, "areEffectsSuppressed") === true;
    }
    default:
      return false;
  }
}

/** Whether a document represents a placed activity template (dnd5e 6.1+ Region, or legacy MeasuredTemplate). */
export function isTemplateDocument(document: FoundryDocument): boolean {
  if (document.documentName === "MeasuredTemplate") return true;
  if (document.documentName !== "Region") return false;
  return Boolean(
    read(document, "flags.dnd5e.item") ||
    read(document, "flags.dnd5e.activity") ||
    read(document, `flags.${MODULE_SCOPE}.templateDisposition`) !== undefined,
  );
}

/** The item whose activity placed a template (via dnd5e 6.1+ `flags.dnd5e.item` / `activity`, else non-token `origin`). */
function templateOriginItem(template: FoundryDocument): FoundryDocument | null {
  const direct = documentFromUuid(asString(read(template, "flags.dnd5e.item")));
  if (isA(direct, "Item")) return direct;
  const activity = asString(read(template, "flags.dnd5e.activity"));
  if (activity) {
    const item = documentFromUuid(activity.split(".").slice(0, -2).join("."));
    if (isA(item, "Item")) return item;
  }
  const origin = asString(read(template, "flags.dnd5e.origin"));
  if (!origin || origin.includes(".Token.")) return null;
  const item = documentFromUuid(origin.split(".").slice(0, -2).join("."));
  return isA(item, "Item") ? item : null;
}

function effectSource(effect: FoundryDocument): FoundryDocument | null {
  let origin = documentFromUuid(asString(read(effect, "origin")));
  if (isA(origin, "ActiveEffect")) origin = origin?.parent ?? null;
  if (isA(origin, "Item", "Actor")) return origin;
  return isA(effect.parent, "Item", "Actor") ? effect.parent : null;
}

/** The actor a blueprint belongs to (for signals, "includes me" and blockers). */
export function ownerActor(document: FoundryDocument): FoundryDocument | null {
  switch (document.documentName) {
    case "Actor":
      return document;
    case "Item":
      return isA(document.parent, "Actor") ? document.parent : null;
    case "ActiveEffect": {
      const parent = document.parent;
      if (isA(parent, "Actor")) return parent;
      return isA(parent, "Item") && isA(parent?.parent, "Actor") ? (parent?.parent ?? null) : null;
    }
    case "Region":
    case "MeasuredTemplate": {
      const item = templateOriginItem(document);
      return item && isA(item.parent, "Actor") ? item.parent : null;
    }
    default:
      return null;
  }
}

/** The document whose roll data a blueprint's formulas use. */
export function rollDataOrigin(document: FoundryDocument): FoundryDocument | null {
  switch (document.documentName) {
    case "Actor":
    case "Item":
      return document;
    case "ActiveEffect":
      return effectSource(document);
    case "Region":
    case "MeasuredTemplate":
      return templateOriginItem(document);
    default:
      return null;
  }
}

/** The item a blueprint belongs to, for "this item only" and item costs. */
export function carrierItem(document: FoundryDocument): FoundryDocument | null {
  switch (document.documentName) {
    case "Item":
      return document;
    case "Region":
    case "MeasuredTemplate":
      return templateOriginItem(document);
    case "ActiveEffect": {
      const source = effectSource(document);
      return isA(source, "Item") ? source : null;
    }
    default:
      return null;
  }
}

/** Roll data of an activity, item or actor (a fresh object each call). */
export function rollDataOf(source: unknown, deterministic = false): Record<string, unknown> {
  const getRollData = read(source, "getRollData");
  if (typeof getRollData !== "function") return {};
  return asRecord(getRollData.call(source, { deterministic }));
}

/** Roll data of a blueprint's origin; a template also carries the level its spell was cast at. */
export function originRollData(document: FoundryDocument, deterministic = false): Record<string, unknown> {
  const data = rollDataOf(rollDataOrigin(document), deterministic);
  const level = asNumber(read(document, "flags.dnd5e.spellLevel"));
  if (isTemplateDocument(document) && level !== null) data.item = { ...asRecord(data.item), level };
  return data;
}

/** Whether a document update touched this module's flags. */
export function touchesBlueprints(changes: unknown): boolean {
  const record = asRecord(changes);
  if (Object.keys(record).some((key) => key.startsWith(`flags.${MODULE_SCOPE}`))) return true;
  const flags = asRecord(record.flags);
  return MODULE_SCOPE in flags || `-=${MODULE_SCOPE}` in flags;
}

/** An update value that deletes its key (Foundry v14's ForcedDeletion; the "-=key" syntax is deprecated). */
export function deletion(): unknown {
  return new foundry.data.operators.ForcedDeletion();
}

/** An update value that replaces an object whole instead of merging into it (v14's ForcedReplacement, formerly "==key"). */
export function replacement(value: unknown): unknown {
  return foundry.data.operators.ForcedReplacement.create(value);
}

const queues = new Map<string, Promise<void>>();

/** Run one actor's read-then-write changes one after another on this client, so they never overwrite each other. */
export function queueFor(actor: FoundryDocument, write: () => Promise<void>): Promise<void> {
  const previous = queues.get(actor.uuid) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(write);
  queues.set(actor.uuid, next);
  return next.finally(() => {
    if (queues.get(actor.uuid) === next) queues.delete(actor.uuid);
  });
}

function rests(actor: FoundryDocument): { short: number; long: number } {
  const stored = asRecord(read(actor, `flags.${MODULE_SCOPE}.rests`));
  return { short: asNumber(stored.short) ?? 0, long: asNumber(stored.long) ?? 0 };
}

/** Now, for limits: the started combat's round and turn, and the actor's rest counters. */
export function usageClock(actor: FoundryDocument): UsageClock {
  const combat = game.combat;
  const started = !!combat && combat.started === true;
  const counted = rests(actor);
  return {
    combatId: started ? combat.id : null,
    round: started ? combat.round : 0,
    turn: started ? (combat.turn ?? 0) : 0,
    shortRests: counted.short,
    longRests: counted.long,
  };
}

function asClock(value: unknown): UsageClock | null {
  const record = asRecord(value);
  if (!Object.keys(record).length) return null;
  return {
    combatId: typeof record.combatId === "string" ? record.combatId : null,
    round: asNumber(record.round) ?? 0,
    turn: asNumber(record.turn) ?? 0,
    shortRests: asNumber(record.shortRests) ?? 0,
    longRests: asNumber(record.longRests) ?? 0,
  };
}

export function isLimitAvailable(
  actor: FoundryDocument,
  blueprintId: string,
  nodeId: string,
  limit: LimitPeriod,
): boolean {
  const record = asClock(read(actor, `flags.${MODULE_SCOPE}.usage.${usageKey(blueprintId, nodeId)}`));
  return limitAvailable(record, usageClock(actor), limit);
}

/** Remember that one limited result applied now. */
export async function recordUsage(
  actor: FoundryDocument,
  blueprintId: string,
  nodeId: string,
): Promise<void> {
  await recordUsages(actor, [{ blueprintId, nodeId }]);
}

/** Record all limited-result uses from one pass in a single actor update. */
export async function recordUsages(
  actor: FoundryDocument,
  entries: readonly { blueprintId: string; nodeId: string }[],
): Promise<void> {
  if (!entries.length) return;
  const clock = usageClock(actor);
  const changes: Record<string, unknown> = {};
  for (const entry of entries)
    changes[`flags.${MODULE_SCOPE}.usage.${usageKey(entry.blueprintId, entry.nodeId)}`] = clock;
  await actor.update(changes);
}

/** dnd5e.restCompleted: count short and long rests so rest limits reset. */
export async function countRest(actor: unknown, result: unknown): Promise<void> {
  if (!actor || typeof actor !== "object" || !("setFlag" in actor)) return;
  const document = actor as FoundryDocument;
  const counted = rests(document);
  const long = read(result, "type") === "long";
  await document.setFlag(MODULE_SCOPE, "rests", {
    short: counted.short + (long ? 0 : 1),
    long: counted.long + (long ? 1 : 0),
  });
}
