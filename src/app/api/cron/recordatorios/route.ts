import { NextRequest } from "next/server";
import { getSetting, q, Row } from "@/lib/db";
import { enviarRecordatorio } from "@/lib/docs";

export const maxDuration = 60;

/** Tarea diaria (Vercel Cron): recuerda por correo los documentos pendientes de firma. */
export async function GET(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) return new Response("No autorizado", { status: 401 });
  const dias = Number(await getSetting("recordatorio_dias", "3"));
  if (!dias) return Response.json({ enviados: 0, motivo: "recordatorios desactivados" });
  const pend = await q<Row>(
    `SELECT d.id FROM documents d JOIN users u ON u.id=d.user_id
     WHERE d.status='pendiente' AND u.active
       AND coalesce(d.last_reminder_at, d.published_at) < now() - ($1 || ' days')::interval
     LIMIT 200`,
    [String(dias)],
  );
  const url = (process.env.APP_URL || req.nextUrl.origin).replace(/\/$/, "");
  let enviados = 0;
  for (const d of pend) if (await enviarRecordatorio(d.id, url, { ip: "tarea-programada" })) enviados++;
  return Response.json({ enviados });
}
