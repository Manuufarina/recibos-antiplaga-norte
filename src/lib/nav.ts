import { redirect } from "next/navigation";

export function ir(path: string, msg?: { ok?: string; error?: string }): never {
  if (!msg) redirect(path);
  const sep = path.includes("?") ? "&" : "?";
  const k = msg.ok ? "ok" : "error";
  redirect(`${path}${sep}${k}=${encodeURIComponent(msg.ok || msg.error || "")}`);
}

export function txt(fd: FormData, k: string): string {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
}
