import { createHash, randomBytes, randomUUID } from "node:crypto";

export function createId(prefix: string) {
  return `${prefix}_${randomUUID()}`;
}

export function createSecret(prefix: string) {
  return `${prefix}_${randomBytes(32).toString("base64url")}`;
}

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function keyPrefix(value: string) {
  return value.slice(0, 14);
}
