import { getUser, reqCtx } from "@/lib/auth";
import { ACCIONES, audit } from "@/lib/audit";
import { q, Row } from "@/lib/db";

function celda(v: unknown): string {
  let s = String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = "'" + s; // evita que Excel interprete fórmulas
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET() {
  const u = await getUser();
  if (!u || u.role === "empleado") return new Response("No autorizado", { status: 401 });
  const rows = await q<Row>("SELECT seq,at,actor,action,entity,entity_id,ip,user_agent,detail,prev_hash,hash FROM audit ORDER BY seq");
  const lineas = ["N;Fecha (UTC);Quien;Accion;Entidad;Identificador;IP;Dispositivo;Detalle;Huella anterior;Huella"];
  for (const r of rows) lineas.push([r.seq, r.at, r.actor, ACCIONES[r.action] ?? r.action, r.entity, r.entity_id, r.ip, r.user_agent, r.detail, r.prev_hash, r.hash].map(celda).join(";"));
  await audit({ ...(await reqCtx()), user: u }, "exportacion", "auditoria", null, `CSV — ${rows.length} asientos`);
  return new Response("﻿" + lineas.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="auditoria.csv"', "Cache-Control": "private, no-store" },
  });
}
