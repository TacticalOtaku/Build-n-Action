interface FontFaceSpec {
  family: string;
  weight: string;
  file: string;
  range: string;
}

const UNICODE_RANGES = {
  cyrillicExt: "U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F",
  cyrillic: "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116",
  latinExt:
    "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF",
  latin:
    "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
} as const;

const FACES: readonly FontFaceSpec[] = [
  {
    family: "BNA Onest",
    weight: "100 900",
    file: "onest-cyrillic-ext-wght-normal.woff2",
    range: UNICODE_RANGES.cyrillicExt,
  },
  {
    family: "BNA Onest",
    weight: "100 900",
    file: "onest-cyrillic-wght-normal.woff2",
    range: UNICODE_RANGES.cyrillic,
  },
  {
    family: "BNA Onest",
    weight: "100 900",
    file: "onest-latin-ext-wght-normal.woff2",
    range: UNICODE_RANGES.latinExt,
  },
  {
    family: "BNA Onest",
    weight: "100 900",
    file: "onest-latin-wght-normal.woff2",
    range: UNICODE_RANGES.latin,
  },
  {
    family: "BNA Unbounded",
    weight: "200 900",
    file: "unbounded-cyrillic-ext-wght-normal.woff2",
    range: UNICODE_RANGES.cyrillicExt,
  },
  {
    family: "BNA Unbounded",
    weight: "200 900",
    file: "unbounded-cyrillic-wght-normal.woff2",
    range: UNICODE_RANGES.cyrillic,
  },
  {
    family: "BNA Unbounded",
    weight: "200 900",
    file: "unbounded-latin-ext-wght-normal.woff2",
    range: UNICODE_RANGES.latinExt,
  },
  {
    family: "BNA Unbounded",
    weight: "200 900",
    file: "unbounded-latin-wght-normal.woff2",
    range: UNICODE_RANGES.latin,
  },
  {
    family: "BNA JetBrains Mono",
    weight: "100 800",
    file: "jetbrains-mono-cyrillic-ext-wght-normal.woff2",
    range: UNICODE_RANGES.cyrillicExt,
  },
  {
    family: "BNA JetBrains Mono",
    weight: "100 800",
    file: "jetbrains-mono-cyrillic-wght-normal.woff2",
    range: UNICODE_RANGES.cyrillic,
  },
  {
    family: "BNA JetBrains Mono",
    weight: "100 800",
    file: "jetbrains-mono-latin-ext-wght-normal.woff2",
    range: UNICODE_RANGES.latinExt,
  },
  {
    family: "BNA JetBrains Mono",
    weight: "100 800",
    file: "jetbrains-mono-latin-wght-normal.woff2",
    range: UNICODE_RANGES.latin,
  },
];

/** Build `@font-face` declarations pointing at the subsetted local `.woff2` fonts under `baseUrl`. */
export function buildFontFaceCss(baseUrl: string): string {
  const prefix = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return FACES.map(
    (face) => `@font-face {
  font-family: "${face.family}";
  font-style: normal;
  font-display: swap;
  font-weight: ${face.weight};
  src: url("${prefix}${face.file}") format("woff2-variations");
  unicode-range: ${face.range};
}`,
  ).join("\n\n");
}
