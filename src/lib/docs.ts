import { q, q1, Row } from "./db";
import { enviarMail } from "./mail";
import { audit } from "./audit";
import { newId, sha256hex } from "./crypto";
import { fmtPeriodo, tipoLabel } from "./util";
import type { User } from "./auth";

export async function guardarArchivo(nombre: string, data: Uint8Array): Promise<{ id: string; sha256: string }> {
  const id = newId();
  const sha = sha256hex(data);
  await q("INSERT INTO files (id,name,size,sha256,data) VALUES ($1,$2,$3,$4,$5)", [id, nombre, data.length, sha, Buffer.from(data)]);
  return { id, sha256: sha };
}

export async function leerArchivo(id: string): Promise<{ name: string; data: Buffer; sha256: string } | null> {
  const r = await q1<Row>("SELECT name,data,sha256 FROM files WHERE id=$1", [id]);
  if (!r) return null;
  return { name: r.name, data: Buffer.from(r.data), sha256: r.sha256 };
}

export function descripcionDoc(d: { tipo: string; titulo: string; periodo: string | null }): string {
  return d.periodo ? `${d.titulo} — ${fmtPeriodo(d.periodo)}` : d.titulo;
}

export async function avisarNuevoDocumento(doc: Row, emp: Row, url: string): Promise<void> {
  const accion = doc.requiere_firma ? "Ingresá al portal para verlo y firmarlo" : "Ingresá al portal para verlo";
  await enviarMail({
    to: emp.email,
    subject: `Nuevo documento disponible: ${descripcionDoc(doc as never)}`,
    text: `Hola ${emp.nombre}:\n\nTenés un nuevo documento disponible: ${tipoLabel(doc.tipo)} — ${descripcionDoc(doc as never)}.\n\n${accion}:\n${url}/mis-documentos`,
  });
}

export async function enviarRecordatorio(docId: string, url: string, ctx: { user?: User | null; ip?: string; ua?: string }): Promise<boolean> {
  const d = await q1<Row>(
    `SELECT d.id,d.tipo,d.titulo,d.periodo,d.published_at,u.email,u.nombre FROM documents d JOIN users u ON u.id=d.user_id
     WHERE d.id=$1 AND d.status='pendiente' AND u.active`,
    [docId],
  );
  if (!d || !d.email) return false;
  const ok = await enviarMail({
    to: d.email,
    subject: `Recordatorio: tenés un documento pendiente de firma`,
    text: `Hola ${d.nombre}:\n\nTe recordamos que tenés pendiente de firma: ${tipoLabel(d.tipo)} — ${descripcionDoc(d as never)}.\n\nIngresá al portal para firmarlo:\n${url}/mis-documentos`,
  });
  await q("UPDATE documents SET last_reminder_at=now() WHERE id=$1", [docId]);
  await audit(ctx, "recordatorio_enviado", "documento", docId, d.email);
  return ok;
}

export type Filtros = { periodo?: string; tipo?: string; estado?: string; empleado?: string };

export async function listarDocumentos(f: Filtros): Promise<Row[]> {
  const cond: string[] = ["d.status NOT IN ('borrador','descartado')"];
  const p: unknown[] = [];
  if (f.periodo) cond.push(`d.periodo=$${p.push(f.periodo)}`);
  if (f.tipo) cond.push(`d.tipo=$${p.push(f.tipo)}`);
  if (f.estado) cond.push(`d.status=$${p.push(f.estado)}`);
  if (f.empleado) cond.push(`d.user_id=$${p.push(f.empleado)}`);
  return q(
    `SELECT d.id,d.tipo,d.categoria,d.titulo,d.periodo,d.status,d.requiere_firma,d.published_at,d.viewed_at,d.signed_at,d.last_reminder_at,
            d.signed_file_id,d.anulado_motivo,u.id AS user_id,u.apellido,u.nombre,u.cuil,u.legajo,s.observacion,s.codigo,s.ip AS firma_ip
     FROM documents d JOIN users u ON u.id=d.user_id LEFT JOIN signatures s ON s.document_id=d.id
     WHERE ${cond.join(" AND ")}
     ORDER BY d.published_at DESC NULLS LAST, u.apellido, u.nombre
     LIMIT 2000`,
    p,
  );
}

export function filtrosDe(sp: Record<string, string | string[] | undefined>): Filtros {
  const v = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string) : undefined);
  return { periodo: v("periodo"), tipo: v("tipo"), estado: v("estado"), empleado: v("empleado") };
}

/** Envía un archivo por partes, para no chocar con el límite de tamaño de respuesta de la plataforma. */
export function respuestaBinaria(data: Uint8Array, headers: Record<string, string>): Response {
  const T = 256 * 1024;
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < data.length; i += T) c.enqueue(data.subarray(i, i + T));
      c.close();
    },
  });
  return new Response(stream, { headers });
}
