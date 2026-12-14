import { describe, expect, it } from "vitest";
import { resolveEditorTheme } from "./sync/settings";

describe("resolveEditorTheme", () => {
  it("follows Foundry's application colour scheme first", () => {
    expect(resolveEditorTheme("light", "dark", false)).toBe("light");
    expect(resolveEditorTheme("dark", "light", true)).toBe("dark");
  });

  it("falls back to Foundry's body theme class when uiConfig is unset", () => {
    expect(resolveEditorTheme(undefined, "light", false)).toBe("light");
    expect(resolveEditorTheme("", "dark", true)).toBe("dark");
  });

  it("follows the browser when Foundry does not choose", () => {
    expect(resolveEditorTheme(undefined, null, true)).toBe("light");
    expect(resolveEditorTheme(undefined, null, false)).toBe("dark");
  });
});
