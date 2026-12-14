import { describe, expect, it } from "vitest";
import en from "../../lang/en.json";
import ru from "../../lang/ru.json";
import { createBlueprint } from "../blueprint/factory";
import { createTranslator } from "../i18n";
import type { BlueprintSource } from "../model/blueprint";
import { deleteBlueprint, readBlueprints, upsertBlueprint } from "./repository";

function blueprint(id: string, name: string, sort = 0): BlueprintSource {
  return createBlueprint({ id, name, sort });
}

const alpha = blueprint("AlphaBlueprint01", "Alpha", 10);
const beta = blueprint("BetaBlueprint002", "Beta", 0);

describe("readBlueprints", () => {
  it("returns nothing for empty or foreign flags", () => {
    expect(readBlueprints(undefined)).toEqual({ blueprints: [], issues: [] });
    expect(readBlueprints({ blueprints: "oops" })).toEqual({ blueprints: [], issues: [] });
  });

  it("reads blueprints sorted by sort, then name", () => {
    const gamma = blueprint("GammaBlueprint03", "Gamma", 0);
    const { blueprints } = readBlueprints({ blueprints: [alpha, gamma, beta] });
    expect(blueprints.map((entry) => entry.name)).toEqual(["Beta", "Gamma", "Alpha"]);
  });

  it("skips damaged blueprints with an issue", () => {
    const { blueprints, issues } = readBlueprints({
      blueprints: [alpha, { id: "BrokenBlueprint1", nodes: 3 }, null],
    });
    expect(blueprints).toEqual([alpha]);
    expect(issues).toEqual([
      { id: "BrokenBlueprint1", code: "invalidBlueprint", values: { path: "schemaVersion" } },
    ]);
    for (const dict of [en, ru]) {
      expect(createTranslator(dict).has(`BNA.Storage.${issues[0]!.code}`)).toBe(true);
    }
  });

  it("keeps only the first blueprint for a duplicate id", () => {
    const duplicate = blueprint(alpha.id, "Duplicate", 99);
    expect(readBlueprints({ blueprints: [alpha, duplicate] }).blueprints).toEqual([alpha]);
  });
});

describe("upsertBlueprint", () => {
  it("appends a new blueprint as flag changes", () => {
    expect(upsertBlueprint({ blueprints: [alpha] }, beta)).toEqual({
      "flags.build-n-action.blueprints": [alpha, beta],
    });
    expect(upsertBlueprint(undefined, beta)).toEqual({
      "flags.build-n-action.blueprints": [beta],
    });
  });

  it("replaces by id in place and keeps other raw entries", () => {
    const damaged = { id: "BrokenBlueprint1" };
    const renamed = { ...alpha, name: "Alpha 2" };
    expect(upsertBlueprint({ blueprints: [alpha, damaged, beta] }, renamed)).toEqual({
      "flags.build-n-action.blueprints": [renamed, damaged, beta],
    });
  });

  it("does not modify the stored flags", () => {
    const scope = { blueprints: [alpha] };
    const before = structuredClone(scope);
    upsertBlueprint(scope, { ...alpha, name: "Changed" });
    expect(scope).toEqual(before);
  });
});

describe("deleteBlueprint", () => {
  it("removes a blueprint as flag changes", () => {
    expect(deleteBlueprint({ blueprints: [alpha, beta] }, alpha)).toEqual({
      "flags.build-n-action.blueprints": [beta],
    });
  });
});
