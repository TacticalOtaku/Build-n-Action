import { describe, expect, it, vi } from "vitest";
import { hasStoredBlueprints, recordUsages, touchesBlueprints } from "./documents";

describe("touchesBlueprints", () => {
  it("sees nested and dotted changes to the module's flags", () => {
    expect(touchesBlueprints({ flags: { "build-n-action": { blueprints: {} } } })).toBe(true);
    expect(touchesBlueprints({ "flags.build-n-action.blueprints": {} })).toBe(true);
    expect(touchesBlueprints({ flags: { "-=build-n-action": null } })).toBe(true);
  });

  it("ignores other changes", () => {
    expect(touchesBlueprints({ name: "Sword" })).toBe(false);
    expect(touchesBlueprints({ flags: { other: { a: 1 } } })).toBe(false);
    expect(touchesBlueprints(null)).toBe(false);
  });
});

describe("hasStoredBlueprints", () => {
  it("recognizes populated blueprint lists and skips empty or non-carrier docs", () => {
    const doc = (documentName: string, blueprints: unknown) =>
      ({
        documentName,
        uuid: `${documentName}.1`,
        flags: { "build-n-action": { blueprints } },
      }) as unknown as FoundryDocument;
    expect(hasStoredBlueprints(doc("Item", [{ id: "bp1" }]))).toBe(true);
    expect(hasStoredBlueprints(doc("Item", []))).toBe(false);
    expect(hasStoredBlueprints(doc("Actor", undefined))).toBe(false);
    expect(hasStoredBlueprints(doc("ChatMessage", [{ id: "bp1" }]))).toBe(false);
  });
});

describe("recordUsages", () => {
  it("writes all limited usages in a single actor update", async () => {
    vi.stubGlobal("game", { combat: null });
    const update = vi.fn().mockResolvedValue(undefined);
    const actor = {
      documentName: "Actor",
      uuid: "Actor.1",
      flags: {},
      update,
    } as unknown as FoundryDocument;
    await recordUsages(actor, [
      { blueprintId: "bp-1", nodeId: "n-1" },
      { blueprintId: "bp-2", nodeId: "n-2" },
    ]);
    expect(update).toHaveBeenCalledTimes(1);
    const patch = update.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(Object.keys(patch)).toHaveLength(2);
    vi.unstubAllGlobals();
  });
});
