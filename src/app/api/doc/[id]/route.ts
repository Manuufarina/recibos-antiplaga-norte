import { NextRequest } from "next/server";
import { getUser, reqCtx } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { q1, Row } from "@/lib/db";
import { leerArchivo } from "@/lib/docs";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const u = await getUser();
  if (!u) return new Response("No autorizado", { status: 401 });
  const d = await q1<Row>("SELECT d.id,d.user_id,d.status,d.file_id,d.signed_file_id,d.tipo,d.periodo,us.cuil FROM documents d LEFT JOIN users us ON us.id=d.user_id WHERE d.id=$1", [id]);
  if (!d) return new Response("No encontrado", { status: 404 });
  if (u.role === "empleado") {
    // El empleado solo accede a sus propios documentos publicados.
    if (u.must_change || !u.adhesion_at || d.user_id !== u.id || !["pendiente", "firmado", "disconforme", "informativo"].includes(d.status)) {
      return new Response("No encontrado", { status: 404 });
    }
  }
  const quiereFirmado = req.nextUrl.searchParams.get("v") !== "original";
  const firmado = quiereFirmado && !!d.signed_file_id;
  const f = await leerArchivo(firmado ? d.signed_file_id : d.file_id);
  if (!f) return new Response("No encontrado", { status: 404 });
  const descarga = req.nextUrl.searchParams.get("dl") === "1";
  if (descarga) await audit({ ...(await reqCtx()), user: u }, "documento_descargado", "documento", id, firmado ? "Copia firmada" : "Original");
  const nombre = `${d.tipo}${d.periodo ? `_${d.periodo}` : ""}${d.cuil ? `_${d.cuil}` : ""}${firmado ? "_firmado" : ""}.pdf`;
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${descarga ? "attachment" : "inline"}; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
