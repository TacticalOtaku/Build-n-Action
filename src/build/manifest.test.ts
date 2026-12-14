import { describe, expect, it } from "vitest";
import { createManifest, MODULE_VERSION } from "./manifest";

describe("createManifest", () => {
  const manifest = createManifest();

  it("describes the 3.0 package for Foundry 14.371 and dnd5e 6.1.2", () => {
    expect(manifest).toMatchObject({
      id: "build-n-action",
      version: MODULE_VERSION,
      authors: [{ name: "TacticalOtaku", url: "https://github.com/TacticalOtaku" }],
      compatibility: { minimum: "14.369", verified: "14.371" },
      esmodules: ["module.mjs"],
      styles: ["module.css"],
      manifest: "https://github.com/TacticalOtaku/Build-n-Action/releases/latest/download/module.json",
      readme: "https://github.com/TacticalOtaku/Build-n-Action/blob/main/README.md",
      changelog: "https://github.com/TacticalOtaku/Build-n-Action/blob/main/CHANGELOG.md",
      bugs: "https://github.com/TacticalOtaku/Build-n-Action/issues",
      license: "https://github.com/TacticalOtaku/Build-n-Action/blob/main/LICENSE",
      socket: true,
    });
    expect(manifest.media).toEqual([
      {
        type: "cover",
        url: "https://raw.githubusercontent.com/TacticalOtaku/Build-n-Action/main/docs/screenshots/editor-graph.png",
        caption: "Visual When → If → Then blueprint editor and inspector in dark theme",
      },
      {
        type: "screenshot",
        url: "https://raw.githubusercontent.com/TacticalOtaku/Build-n-Action/main/docs/screenshots/editor-test-simulator.png",
        caption: "Built-in Test simulator showing evaluated steps and applied roll bonuses",
      },
      {
        type: "screenshot",
        url: "https://raw.githubusercontent.com/TacticalOtaku/Build-n-Action/main/docs/screenshots/editor-templates.png",
        caption: "Built-in template gallery with 14 ready-to-use D&D 5e blueprint presets",
      },
    ]);
    expect(manifest.relationships.systems).toEqual([
      { id: "dnd5e", type: "system", compatibility: { minimum: "6.1.0", verified: "6.1.2" } },
    ]);
  });

  it("recommends Midi QOL 14.7.3 and DAE 14.6.12", () => {
    expect(manifest.relationships.recommends).toEqual([
      { id: "midi-qol", type: "module", compatibility: { minimum: "14.7.0", verified: "14.7.3" } },
      { id: "dae", type: "module", compatibility: { minimum: "14.6.11", verified: "14.6.12" } },
    ]);
  });

  it("ships English and Russian", () => {
    expect(manifest.languages.map((language) => [language.lang, language.path])).toEqual([
      ["en", "lang/en.json"],
      ["ru", "lang/ru.json"],
    ]);
  });

  it("declares the region behavior that hears tokens entering and leaving", () => {
    expect(manifest.documentTypes).toEqual({ RegionBehavior: { blueprints: {} } });
  });

  it("points the download at the release of this version", () => {
    expect(createManifest("2.1.0").download).toBe(
      "https://github.com/TacticalOtaku/Build-n-Action/releases/download/v2.1.0/build-n-action-v2.1.0.zip",
    );
  });
});
