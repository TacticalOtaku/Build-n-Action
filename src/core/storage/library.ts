import { validateBlueprintSource } from "../blueprint/validate";
import type { BlueprintSource } from "../model/blueprint";
import { asRecord } from "../data/data";

const EXPORT_TYPE = "build-n-action.blueprints";

export interface ImportResult {
  blueprints: BlueprintSource[];
  /** Entries that were not valid blueprints. */
  rejected: number;
  error: "invalidJson" | null;
}

function readEntry(raw: unknown): BlueprintSource | null {
  const result = validateBlueprintSource(raw);
  return result.ok ? result.value : null;
}

function parseJson(text: string): { ok: true; data: unknown } | { ok: false } {
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

function extractEntries(data: unknown): unknown[] {
  const record = asRecord(data);
  if (Array.isArray(data)) return data;
  if (record.type === EXPORT_TYPE && Array.isArray(record.blueprints)) return record.blueprints;
  return [data];
}

/** The world library's entries: valid blueprints, the first of each id. */
export function readLibrary(value: unknown): BlueprintSource[] {
  const list: BlueprintSource[] = [];
  const ids = new Set<string>();
  for (const raw of Array.isArray(value) ? value : []) {
    const entry = readEntry(raw);
    if (!entry || ids.has(entry.id)) continue;
    ids.add(entry.id);
    list.push(entry);
  }
  return list;
}

export function updateLibrary(
  list: readonly BlueprintSource[],
  change: { save: BlueprintSource } | { saveMany: readonly BlueprintSource[] } | { removeId: string },
): BlueprintSource[] {
  if ("removeId" in change) return list.filter((entry) => entry.id !== change.removeId);
  const incoming = "save" in change ? [change.save] : change.saveMany;
  return incoming.reduce<BlueprintSource[]>(
    (acc, blueprint) =>
      acc.some((entry) => entry.id === blueprint.id)
        ? acc.map((entry) => (entry.id === blueprint.id ? blueprint : entry))
        : [...acc, blueprint],
    [...list],
  );
}

export function exportBlueprints(blueprints: readonly BlueprintSource[]): string {
  return JSON.stringify({ type: EXPORT_TYPE, version: 2, blueprints: [...blueprints] }, null, 2);
}

/** Blueprints from exported JSON, a bare blueprint or an array. */
export function importBlueprints(text: string): ImportResult {
  const parsed = parseJson(text);
  if (!parsed.ok) return { blueprints: [], rejected: 0, error: "invalidJson" };
  const blueprints: BlueprintSource[] = [];
  let rejected = 0;
  for (const raw of extractEntries(parsed.data)) {
    const entry = readEntry(raw);
    if (entry) blueprints.push(entry);
    else rejected++;
  }
  return { blueprints, rejected, error: null };
}
