import { NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { getUser, reqCtx } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { filtrosDe, listarDocumentos } from "@/lib/docs";
import { ESTADOS, fmtCuil, fmtFecha, fmtPeriodo, tipoLabel } from "@/lib/util";

export async function GET(req: NextRequest) {
  const u = await getUser();
  if (!u || u.role === "empleado") return new Response("No autorizado", { status: 401 });
  const f = filtrosDe(Object.fromEntries(req.nextUrl.searchParams));
  const docs = await listarDocumentos(f);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Seguimiento");
  ws.columns = [
    { header: "Apellido", key: "apellido", width: 20 },
    { header: "Nombre", key: "nombre", width: 20 },
    { header: "CUIL", key: "cuil", width: 16 },
    { header: "Legajo", key: "legajo", width: 10 },
    { header: "Tipo", key: "tipo", width: 24 },
    { header: "Título", key: "titulo", width: 28 },
    { header: "Período", key: "periodo", width: 16 },
    { header: "Estado", key: "estado", width: 26 },
    { header: "Publicado", key: "publicado", width: 18 },
    { header: "Abierto", key: "abierto", width: 18 },
    { header: "Firmado", key: "firmado", width: 18 },
    { header: "Observación", key: "observacion", width: 40 },
    { header: "Código de verificación", key: "codigo", width: 20 },
    { header: "IP de firma", key: "ip", width: 16 },
    { header: "Último recordatorio", key: "recordatorio", width: 18 },
  ];
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  for (const d of docs) {
    ws.addRow({
      apellido: d.apellido, nombre: d.nombre, cuil: fmtCuil(d.cuil), legajo: d.legajo ?? "", tipo: tipoLabel(d.tipo), titulo: d.titulo,
      periodo: d.periodo ? fmtPeriodo(d.periodo) : "", estado: ESTADOS[d.status]?.label ?? d.status,
      publicado: d.published_at ? fmtFecha(d.published_at) : "", abierto: d.viewed_at ? fmtFecha(d.viewed_at) : "", firmado: d.signed_at ? fmtFecha(d.signed_at) : "",
      observacion: d.observacion ?? d.anulado_motivo ?? "", codigo: d.codigo ?? "", ip: d.firma_ip ?? "", recordatorio: d.last_reminder_at ? fmtFecha(d.last_reminder_at) : "",
    });
  }
  const buf = await wb.xlsx.writeBuffer();
  await audit({ ...(await reqCtx()), user: u }, "exportacion", "documentos", null, `Excel — ${docs.length} filas — filtros ${JSON.stringify(f)}`);
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="seguimiento${f.periodo ? `_${f.periodo}` : ""}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
