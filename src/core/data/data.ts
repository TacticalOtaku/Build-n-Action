// Node data is user-editable and may come from older or foreign sources, so every
// reader tolerates any input and falls back to an empty value of the right type.

export function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function asStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

export function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function asBoolean(value: unknown): boolean {
  return value === true;
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Apply a string replacement to every string inside plain data (records and arrays). */
export function mapStringsDeep<T>(value: T, replace: (text: string) => string): T {
  if (typeof value === "string") return replace(value) as T;
  if (Array.isArray(value)) return value.map((entry) => mapStringsDeep(entry, replace)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, mapStringsDeep(entry, replace)]),
    ) as T;
  }
  return value;
}

/** Whether any string nested inside plain data contains `needle` (without JSON serialization). */
export function hasStringDeep(value: unknown, needle: string): boolean {
  if (typeof value === "string") return value.includes(needle);
  if (Array.isArray(value)) return value.some((entry) => hasStringDeep(entry, needle));
  if (value && typeof value === "object")
    return Object.values(value).some((entry) => hasStringDeep(entry, needle));
  return false;
}
