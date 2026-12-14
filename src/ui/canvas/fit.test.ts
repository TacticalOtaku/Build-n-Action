import { describe, expect, it } from "vitest";
import { fitOptions } from "./fit";

function stage(height: number, width = 800): HTMLElement {
  return { clientHeight: height, clientWidth: width } as unknown as HTMLElement;
}

describe("fitOptions", () => {
  it("keeps the toolbar strip free at the top with clean margins", () => {
    expect(fitOptions(stage(540, 800)).padding).toEqual({
      top: "72px",
      right: "48px",
      bottom: "48px",
      left: "48px",
    });
    expect(fitOptions(stage(540, 450)).padding).toEqual({
      top: "72px",
      right: "24px",
      bottom: "24px",
      left: "24px",
    });
  });

  it("falls back to proportional room on a stage too short for it", () => {
    expect(fitOptions(stage(200)).padding).toEqual({
      top: "14%",
      right: "6%",
      bottom: "10%",
      left: "6%",
    });
    expect(fitOptions(null).padding).toEqual({ top: "14%", right: "6%", bottom: "10%", left: "6%" });
  });

  it("merges extra options", () => {
    expect(fitOptions(null, { duration: 300 })).toMatchObject({ maxZoom: 1, minZoom: 0.3, duration: 300 });
  });
});
