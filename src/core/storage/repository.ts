import { validateBlueprintSource } from "../blueprint/validate";
import type { BlueprintSource } from "../model/blueprint";
import { MODULE_SCOPE } from "../data/constants";
import { asRecord, asString } from "../data/data";

/** A stored entry that could not be read as-is; shown in the editor's lint panel. */
export interface RepositoryIssue {
  id: string;
  code: "invalidBlueprint";
  values?: Record<string, string>;
}

export interface ReadResult {
  blueprints: BlueprintSource[];
  issues: RepositoryIssue[];
}

function storedEntries(value: unknown): unknown[] {
  return Array.isArray(value) ? value.filter(Boolean) : [];
}

function storedId(entry: unknown): string {
  return asString(asRecord(entry).id);
}

function byOrder(left: BlueprintSource, right: BlueprintSource): number {
  return left.sort - right.sort || left.name.localeCompare(right.name);
}

function replaceOrAppend(stored: unknown[], blueprint: BlueprintSource): unknown[] {
  const index = stored.findIndex((entry) => storedId(entry) === blueprint.id);
  return index < 0
    ? [...stored, blueprint]
    : stored.map((entry, position) => (position === index ? blueprint : entry));
}

function asFlagChanges(blueprints: unknown[]): Record<string, unknown> {
  return { [`flags.${MODULE_SCOPE}.blueprints`]: blueprints };
}

/** The blueprints stored on a document. */
export function readBlueprints(scope: unknown): ReadResult {
  const flags = asRecord(scope);
  const blueprints: BlueprintSource[] = [];
  const issues: RepositoryIssue[] = [];
  const ids = new Set<string>();

  for (const raw of storedEntries(flags.blueprints)) {
    const result = validateBlueprintSource(raw);
    if (!result.ok) {
      issues.push({
        id: storedId(raw),
        code: "invalidBlueprint",
        values: { path: result.issues[0]?.path || "—" },
      });
      continue;
    }
    if (ids.has(result.value.id)) continue;
    ids.add(result.value.id);
    blueprints.push(result.value);
  }

  return { blueprints: blueprints.sort(byOrder), issues };
}

/** Flag changes to save a blueprint (replacing an existing id in place or appending it). */
export function upsertBlueprint(scope: unknown, blueprint: BlueprintSource): Record<string, unknown> {
  const stored = storedEntries(asRecord(scope).blueprints);
  return asFlagChanges(replaceOrAppend(stored, blueprint));
}

/** Flag changes to delete a blueprint by id. */
export function deleteBlueprint(
  scope: unknown,
  blueprint: Pick<BlueprintSource, "id">,
): Record<string, unknown> {
  const stored = storedEntries(asRecord(scope).blueprints);
  return asFlagChanges(stored.filter((entry) => storedId(entry) !== blueprint.id));
}
