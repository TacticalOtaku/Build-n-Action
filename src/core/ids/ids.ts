import { BLUEPRINT_NAME } from "../data/constants";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** A random alphanumeric id; 16 characters matches Foundry document ids. */
export function randomId(length = 16): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let id = "";
  for (const byte of bytes) id += ALPHABET.charAt(byte % ALPHABET.length);
  return id;
}

/** Whether a value has the shape of a Foundry document id (and thus a blueprint id). */
export function isValidId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9]{16}$/.test(value);
}

export function blueprintUuid(parentUuid: string, id: string): string {
  return `${parentUuid}.${BLUEPRINT_NAME}.${id}`;
}

const UUID_PATTERN = new RegExp(`^(.+)\\.${BLUEPRINT_NAME}\\.([A-Za-z0-9]{16})$`);

/** Split a blueprint UUID into its parent document UUID and blueprint id. */
export function parseBlueprintUuid(uuid: string): { parentUuid: string; id: string } | null {
  const match = UUID_PATTERN.exec(uuid);
  if (!match?.[1] || !match[2]) return null;
  return { parentUuid: match[1], id: match[2] };
}
