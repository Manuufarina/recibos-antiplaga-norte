import { NextRequest } from "next/server";
import JSZip from "jszip";
import { getUser, reqCtx } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { q, Row } from "@/lib/db";
import { filtrosDe, leerArchivo, listarDocumentos } from "@/lib/docs";
import { ESTADOS, fmtFecha } from "@/lib/util";

export const maxDuration = 60;
const MAX = 400;

function limpio(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9_-]+/g, "_");
}

export async function GET(req: NextRequest) {
  const u = await getUser();
  if (!u || u.role === "empleado") return new Response("No autorizado", { status: 401 });
  const f = filtrosDe(Object.fromEntries(req.nextUrl.searchParams));
  const docs = (await listarDocumentos(f)).filter((d) => d.status !== "anulado");
  if (docs.length === 0) return new Response("No hay documentos para descargar con esos filtros.", { status: 404 });
  if (docs.length > MAX) return new Response(`Son ${docs.length} documentos: filtrá por período para descargar hasta ${MAX} por vez.`, { status: 413 });
  const archivos = await q<Row>("SELECT id,file_id,signed_file_id FROM documents WHERE id = ANY($1::text[])", [docs.map((d) => d.id)]);
  const porId = new Map(archivos.map((a) => [a.id, a]));
  const zip = new JSZip();
  const indice = ["Archivo;Apellido;Nombre;CUIL;Tipo;Periodo;Estado;Firmado;Codigo de verificacion;SHA-256"];
  for (const d of docs) {
    const a = porId.get(d.id);
    const firmado = !!a?.signed_file_id;
    const file = await leerArchivo(firmado ? a!.signed_file_id : a!.file_id);
    if (!file) continue;
    const nombre = `${d.periodo ?? "sin-periodo"}/${limpio(d.tipo)}_${limpio(d.apellido)}_${limpio(d.nombre)}_${d.cuil}_${d.id.slice(0, 8)}${firmado ? "_firmado" : "_sin-firmar"}.pdf`;
    zip.file(nombre, file.data);
    indice.push([nombre, d.apellido, d.nombre, d.cuil, d.tipo, d.periodo ?? "", ESTADOS[d.status]?.label ?? d.status, d.signed_at ? fmtFecha(d.signed_at) : "", d.codigo ?? "", file.sha256].join(";"));
  }
  zip.file("indice.csv", "﻿" + indice.join("\r\n"));
  const buf = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  await audit({ ...(await reqCtx()), user: u }, "exportacion", "documentos", null, `ZIP — ${docs.length} documentos — filtros ${JSON.stringify(f)}`);
  return new Response(buf as unknown as BodyInit, {
    headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="documentos${f.periodo ? `_${f.periodo}` : ""}.zip"`, "Cache-Control": "private, no-store" },
  });
}
