import { getUser } from "@/lib/auth";
import { q1, Row } from "@/lib/db";
import { leerArchivo } from "@/lib/docs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const u = await getUser();
  if (!u || u.role === "empleado") return new Response("No autorizado", { status: 401 });
  const b = await q1<Row>("SELECT file_id,tipo,periodo FROM batches WHERE id=$1", [id]);
  const f = b && (await leerArchivo(b.file_id));
  if (!b || !f) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(f.data), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="lote_${b.tipo}_${b.periodo}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
