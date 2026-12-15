"use server";

import { q } from "@/lib/db";
import { getUser } from "@/lib/auth";

const MAX_PARTE = 3 * 1024 * 1024;
const MAX_PARTES = 20;

/** Recibe una parte de un archivo grande. Las partes se unen al procesar el formulario. */
export async function subirParte(fd: FormData): Promise<{ ok: boolean; error?: string }> {
  const u = await getUser();
  if (!u || u.role === "empleado" || u.must_change) return { ok: false, error: "Tu sesión venció. Volvé a ingresar." };
  const id = String(fd.get("id") ?? "");
  const idx = Number(fd.get("idx"));
  const parte = fd.get("parte");
  if (!/^[0-9a-f-]{36}$/.test(id) || !Number.isInteger(idx) || idx < 0 || idx >= MAX_PARTES) return { ok: false, error: "El archivo supera el máximo de 50 MB." };
  if (!(parte instanceof Blob) || parte.size === 0 || parte.size > MAX_PARTE) return { ok: false, error: "No se pudo subir el archivo." };
  if (idx === 0) await q("DELETE FROM uploads WHERE created_at < now() - interval '1 day'"); // restos de subidas incompletas
  await q("INSERT INTO uploads (id,idx,data,created_by) VALUES ($1,$2,$3,$4) ON CONFLICT (id,idx) DO UPDATE SET data=EXCLUDED.data", [
    id, idx, Buffer.from(await parte.arrayBuffer()), u.id,
  ]);
  return { ok: true };
}
