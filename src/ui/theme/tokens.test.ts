/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
const editorCss = readFileSync(new URL("./editor.css", import.meta.url), "utf8");
const stylesCss = readFileSync(new URL("../../foundry/styles.css", import.meta.url), "utf8");

function blockFrom(source: string, selector: string): Record<string, string> {
  const start = source.indexOf(`${selector} {`);
  const body = source.slice(source.indexOf("{", start) + 1, source.indexOf("}", start));
  return Object.fromEntries(
    [...body.matchAll(/(--bna-[\w-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2]!.trim()]),
  );
}

function luminance(hex: string): number {
  const channels = [1, 3, 5]
    .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const dark = blockFrom(css, ".bna-app");
const light = { ...dark, ...blockFrom(css, `.bna-app[data-theme="light"]`) };
const surfaceDark = blockFrom(stylesCss, "body.theme-dark .bna-surface,\n.themed.theme-dark .bna-surface");
const surfaceLight = blockFrom(stylesCss, "body.theme-light .bna-surface,\n.themed.theme-light .bna-surface");

describe("theme tokens", () => {
  it("uses the Obsidian & Warm Parchment palette", () => {
    expect(dark["--bna-paper"]?.toUpperCase()).toBe("#0B0D12");
    expect(dark["--bna-raised"]?.toUpperCase()).toBe("#12151D");
    expect(dark["--bna-ink"]?.toUpperCase()).toBe("#F0EDE6");
    expect(light["--bna-paper"]?.toUpperCase()).toBe("#F4EFE6");
    expect(light["--bna-ink"]?.toUpperCase()).toBe("#1C1915");
  });

  it.each([
    ["dark", dark],
    ["light", light],
  ] as const)("keeps %s text readable across all surfaces (WCAG AA)", (_name, tokens) => {
    for (const text of [
      "--bna-ink",
      "--bna-muted",
      "--bna-when-text",
      "--bna-if-text",
      "--bna-then-text",
      "--bna-danger",
    ]) {
      for (const surface of ["--bna-paper", "--bna-raised", "--bna-elevated", "--bna-sunken"]) {
        expect(contrast(tokens[text]!, tokens[surface]!), `${text} on ${surface}`).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    }
    expect(contrast(tokens["--bna-cta-ink"]!, tokens["--bna-cta-bg"]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokens["--bna-then-ink"]!, tokens["--bna-then"]!)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ["foundry surface dark", surfaceDark],
    ["foundry surface light", surfaceLight],
  ] as const)("keeps %s roll-panel text readable (WCAG AA)", (_name, tokens) => {
    for (const text of ["--bna-ink", "--bna-muted", "--bna-when-text", "--bna-if-text", "--bna-then-text"]) {
      for (const surface of ["--bna-paper", "--bna-raised", "--bna-sunken"]) {
        expect(contrast(tokens[text]!, tokens[surface]!), `${text} on ${surface}`).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    }
    expect(contrast(tokens["--bna-then-ink"]!, tokens["--bna-then"]!)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the base button color reset below button variant selectors", () => {
    expect(editorCss).toContain(":where(.bna-app) button {");
    expect(editorCss).not.toMatch(/^\s*\.bna-app button\s*\{/m);
  });
});
