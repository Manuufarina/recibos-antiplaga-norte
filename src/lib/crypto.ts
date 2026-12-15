import { createHash, randomBytes, randomInt } from "node:crypto";

export function sha256hex(data: Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex");
}
export function newId(): string {
  return crypto.randomUUID();
}
export function tokenAleatorio(): string {
  return randomBytes(32).toString("hex");
}
export function codigoNumerico(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function codigoVerificacion(): string {
  let s = "";
  for (let i = 0; i < 12; i++) s += ALFABETO[randomInt(0, ALFABETO.length)];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
