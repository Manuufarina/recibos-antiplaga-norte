"use server";

import { q, q1, Row, getSetting, setSetting } from "@/lib/db";
import { baseUrl, reqCtx, requireAdmin, requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { enviarMail, modoDemo } from "@/lib/mail";
import { newId } from "@/lib/crypto";
import { contarPaginas, cuilsEn, dividirPdf, nombreEn, nombresPorPosicion, textoPorPagina } from "@/lib/pdf";
import { avisarNuevoDocumento, enviarRecordatorio, guardarArchivo } from "@/lib/docs";
import { CATEGORIAS_LEGAJO, TIPOS, TipoDoc, cuilValido, fmtPeriodo, soloDigitos, tipoLabel } from "@/lib/util";
import { ir, txt } from "@/lib/nav";
import { enviarActivacion } from "@/lib/activacion";
import type { User } from "@/lib/auth";

const MAX_BYTES = 50 * 1024 * 1024;

/** Lee el PDF del formulario: subido por partes (archivos grandes) o adjunto directo. */
async function leerPdf(fd: FormData, campo: string, volver: string, userId: string): Promise<{ nombre: string; bytes: Uint8Array }> {
  let bytes: Uint8Array;
  let nombre: string;
  const uploadId = txt(fd, "upload_id");
  if (uploadId) {
    const partes = await q<Row>("SELECT data FROM uploads WHERE id=$1 AND created_by=$2 ORDER BY idx", [uploadId, userId]);
    await q("DELETE FROM uploads WHERE id=$1 AND created_by=$2", [uploadId, userId]);
    if (!partes.length) ir(volver, { error: "No se recibió el archivo. Probá subirlo de nuevo." });
    bytes = new Uint8Array(Buffer.concat(partes.map((p) => Buffer.from(p.data))));
    nombre = txt(fd, "archivo_nombre").slice(0, 200) || "documento.pdf";
  } else {
    const f = fd.get(campo);
    if (!(f instanceof File) || f.size === 0) ir(volver, { error: "Seleccioná un archivo PDF." });
    bytes = new Uint8Array(await f.arrayBuffer());
    nombre = f.name;
  }
  if (bytes.length > MAX_BYTES) ir(volver, { error: "El archivo supera el máximo de 50 MB." });
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") ir(volver, { error: "El archivo no es un PDF válido." });
  return { nombre, bytes };
}

export async function subirLote(fd: FormData) {
  const actor = await requireStaff();
  const volver = "/admin/cargar";
  const tipo = txt(fd, "tipo") as TipoDoc;
  const periodo = txt(fd, "periodo");
  if (!TIPOS[tipo]?.masivo) ir(volver, { error: "Tipo de documento inválido." });
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) ir(volver, { error: "Indicá el período (mes y año)." });
  const { nombre, bytes } = await leerPdf(fd, "archivo", volver, actor.id);

  let textos: string[];
  let nombres: ({ apellido: string; nombre: string } | null)[] = [];
  let paginas: number;
  try {
    paginas = await contarPaginas(bytes);
    textos = await textoPorPagina(bytes);
    nombres = await nombresPorPosicion(bytes).catch(() => []);
  } catch {
    ir(volver, { error: "No se pudo leer el PDF. Verificá que no esté dañado ni protegido con contraseña." });
  }
  if (paginas > 200) ir(volver, { error: "El PDF tiene demasiadas páginas (máximo 200)." });

  const cuitEmpresa = soloDigitos(await getSetting("cuit"));
  const empleados = await q<Row>("SELECT id,cuil FROM users WHERE role='empleado'");
  const porCuil = new Map(empleados.map((e) => [e.cuil as string, e.id as string]));

  // Una página por empleado; si un mismo CUIL ocupa páginas consecutivas, se agrupan en un solo documento.
  type Grupo = { paginas: number[]; userId: string | null; cuil: string | null };
  const grupos: Grupo[] = [];
  const ctxAudit = { ...(await reqCtx()), user: actor };
  let creados = 0;
  for (let i = 0; i < paginas; i++) {
    const hallados = cuilsEn(textos[i] ?? "").filter((c) => c !== cuitEmpresa);
    const conocidos = hallados.filter((c) => porCuil.has(c));
    // CUIL de personas (20, 23, 24, 27): se descartan los de empresas (30, 33, 34).
    const personales = hallados.filter((c) => !/^3[034]/.test(c));
    let userId = conocidos.length === 1 ? porCuil.get(conocidos[0])! : null;
    if (!userId && conocidos.length === 0 && personales.length === 1) {
      // Recibo de alguien que todavía no existe en el sistema: se crea el empleado con los datos del recibo.
      const n = nombres[i] ?? nombreEn(textos[i] ?? "");
      const nuevoId = newId();
      const apellido = n?.apellido ?? "(Completar nombre)";
      const nombre = n?.nombre ?? "";
      await q("INSERT INTO users (id,cuil,role,nombre,apellido) VALUES ($1,$2,'empleado',$3,$4)", [nuevoId, personales[0], nombre, apellido]);
      await audit(ctxAudit, "usuario_creado", "usuario", nuevoId, `Empleado ${apellido}, ${nombre} (${personales[0]}) — creado automáticamente desde el recibo`);
      porCuil.set(personales[0], nuevoId);
      userId = nuevoId;
      creados++;
    }
    else if (userId) {
      // Empleado creado en una carga anterior sin que se pudiera leer su nombre: se completa ahora.
      const n = nombres[i] ?? nombreEn(textos[i] ?? "");
      if (n) await q("UPDATE users SET apellido=$2, nombre=$3 WHERE id=$1 AND apellido='(Completar nombre)'", [userId, n.apellido, n.nombre]);
    }
    const cuil = conocidos[0] ?? personales[0] ?? hallados[0] ?? null;
    const ult = grupos[grupos.length - 1];
    if (userId && ult && ult.userId === userId) ult.paginas.push(i);
    else grupos.push({ paginas: [i], userId, cuil });
  }

  const original = await guardarArchivo(nombre, bytes);
  const batchId = newId();
  await q("INSERT INTO batches (id,tipo,periodo,file_id,paginas,created_by) VALUES ($1,$2,$3,$4,$5,$6)", [batchId, tipo, periodo, original.id, paginas, actor.id]);
  const partes = await dividirPdf(bytes, grupos.map((g) => g.paginas));
  for (const [i, g] of grupos.entries()) {
    const parte = partes[i];
    const f = await guardarArchivo(`${tipo}_${periodo}_p${g.paginas[0] + 1}.pdf`, parte);
    await q(
      `INSERT INTO documents (id,batch_id,tipo,titulo,periodo,user_id,cuil_detectado,pagina,file_id,original_sha256,requiere_firma,status,created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,'borrador',$11)`,
      [newId(), batchId, tipo, tipoLabel(tipo), periodo, g.userId, g.cuil, g.paginas[0] + 1, f.id, f.sha256, actor.id],
    );
  }
  const asignados = grupos.filter((g) => g.userId).length;
  await audit(ctxAudit, "lote_cargado", "lote", batchId, `${tipoLabel(tipo)} ${fmtPeriodo(periodo)} — ${paginas} páginas, ${asignados}/${grupos.length} asignados automáticamente — SHA-256 ${original.sha256}`);
  const sinTexto = textos.every((t) => !(t ?? "").trim());
  ir(`/admin/lotes/${batchId}`, sinTexto
    ? { error: "El PDF no tiene texto seleccionable (parece escaneado): no se pudo leer ningún CUIL. Asigná cada página a mano." }
    : { ok: `PDF procesado: ${asignados} de ${grupos.length} recibos asignados automáticamente.${creados ? ` Se crearon ${creados} empleados nuevos a partir de los recibos: completá su correo acá abajo.` : ""} Revisá y publicá.` });
}

async function aplicarAsignaciones(fd: FormData, batchId: string): Promise<void> {
  const docs = await q<Row>("SELECT id FROM documents WHERE batch_id=$1 AND status IN ('borrador','descartado')", [batchId]);
  for (const d of docs) {
    const v = txt(fd, `asig_${d.id}`);
    if (v === "descartar") await q("UPDATE documents SET status='descartado', user_id=NULL WHERE id=$1", [d.id]);
    else if (v) {
      const ok = await q1("SELECT 1 AS x FROM users WHERE id=$1 AND role='empleado'", [v]);
      if (ok) await q("UPDATE documents SET status='borrador', user_id=$2 WHERE id=$1", [d.id, v]);
    } else await q("UPDATE documents SET status='borrador', user_id=NULL WHERE id=$1", [d.id]);
  }
}

/** Completa nombre y correo de los empleados creados desde el lote; al cargar el correo se envía la activación. */
async function aplicarDatosEmpleados(fd: FormData, batchId: string, actor: User): Promise<string[]> {
  const errores: string[] = [];
  const emps = await q<Row>(
    "SELECT DISTINCT u.id,u.cuil,u.nombre,u.apellido,u.email,u.active FROM documents d JOIN users u ON u.id=d.user_id WHERE d.batch_id=$1 AND u.password_hash IS NULL",
    [batchId],
  );
  for (const u of emps) {
    if (!fd.has(`emp_${u.id}_apellido`)) continue;
    const apellido = txt(fd, `emp_${u.id}_apellido`) || u.apellido;
    const nombre = txt(fd, `emp_${u.id}_nombre`) || u.nombre;
    const email = txt(fd, `emp_${u.id}_email`).toLowerCase();
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      errores.push(`${apellido}: el correo "${email}" no es válido.`);
      continue;
    }
    const nuevoEmail = email || u.email;
    if (apellido === u.apellido && nombre === u.nombre && nuevoEmail === u.email) continue;
    await q("UPDATE users SET apellido=$2,nombre=$3,email=$4 WHERE id=$1", [u.id, apellido, nombre, nuevoEmail]);
    await audit({ ...(await reqCtx()), user: actor }, "usuario_editado", "usuario", u.id, `Datos completados desde el lote: ${apellido}, ${nombre}${nuevoEmail ? ` — ${nuevoEmail}` : ""}`);
    if (nuevoEmail && nuevoEmail !== u.email && u.active) await enviarActivacion({ ...u, apellido, nombre, email: nuevoEmail }, actor);
  }
  return errores;
}

export async function guardarLote(fd: FormData) {
  const actor = await requireStaff();
  const batchId = txt(fd, "batch");
  const b = await q1<Row>("SELECT status FROM batches WHERE id=$1", [batchId]);
  if (!b || b.status !== "borrador") ir("/admin/cargar", { error: "El lote no existe o ya fue publicado." });
  await aplicarAsignaciones(fd, batchId);
  const errores = await aplicarDatosEmpleados(fd, batchId, actor);
  await audit({ ...(await reqCtx()), user: actor }, "lote_asignado", "lote", batchId);
  ir(`/admin/lotes/${batchId}`, errores.length ? { error: errores.join(" ") } : { ok: "Cambios guardados." });
}

export async function publicarLote(fd: FormData) {
  const actor = await requireStaff();
  const batchId = txt(fd, "batch");
  const b = await q1<Row>("SELECT status,tipo,periodo FROM batches WHERE id=$1", [batchId]);
  if (!b || b.status !== "borrador") ir("/admin/cargar", { error: "El lote no existe o ya fue publicado." });
  await aplicarAsignaciones(fd, batchId);
  const errores = await aplicarDatosEmpleados(fd, batchId, actor);
  if (errores.length) ir(`/admin/lotes/${batchId}`, { error: errores.join(" ") });
  const sinAsignar = await q1<Row>("SELECT count(*)::int AS n FROM documents WHERE batch_id=$1 AND status='borrador' AND user_id IS NULL", [batchId]);
  if (sinAsignar!.n > 0) ir(`/admin/lotes/${batchId}`, { error: `Quedan ${sinAsignar!.n} páginas sin asignar. Asignalas a un empleado o descartalas antes de publicar.` });
  const docs = await q<Row>(
    `UPDATE documents SET status='pendiente', published_at=now() WHERE batch_id=$1 AND status='borrador' AND user_id IS NOT NULL
     RETURNING id,tipo,titulo,periodo,user_id,requiere_firma,original_sha256`,
    [batchId],
  );
  if (!docs.length) ir(`/admin/lotes/${batchId}`, { error: "No hay documentos para publicar." });
  await q("UPDATE batches SET status='publicado', published_at=now() WHERE id=$1", [batchId]);
  const ctx = { ...(await reqCtx()), user: actor };
  const url = await baseUrl();
  await audit(ctx, "lote_publicado", "lote", batchId, `${docs.length} documentos`);
  for (const d of docs) {
    const emp = await q1<Row>("SELECT nombre,apellido,cuil,email FROM users WHERE id=$1", [d.user_id]);
    await audit(ctx, "documento_publicado", "documento", d.id, `${tipoLabel(d.tipo)} ${fmtPeriodo(d.periodo)} → ${emp!.apellido}, ${emp!.nombre} (${emp!.cuil}) — SHA-256 ${d.original_sha256}`);
    await avisarNuevoDocumento(d, emp!, url);
  }
  const sinCorreo = await q1<Row>("SELECT count(DISTINCT u.id)::int AS n FROM documents d JOIN users u ON u.id=d.user_id WHERE d.batch_id=$1 AND d.status='pendiente' AND u.email IS NULL", [batchId]);
  const aviso = sinCorreo!.n > 0 ? ` Atención: ${sinCorreo!.n} empleado(s) no tienen correo cargado; no reciben el aviso ni pueden firmar hasta que lo completes en Empleados.` : "";
  ir(`/admin/documentos?periodo=${b.periodo}&tipo=${b.tipo}`, { ok: `Se publicaron ${docs.length} documentos y se avisó por correo a cada empleado.${aviso}` });
}

export async function descartarLote(fd: FormData) {
  const actor = await requireAdmin();
  const batchId = txt(fd, "batch");
  const b = await q1<Row>("SELECT status FROM batches WHERE id=$1", [batchId]);
  if (!b || b.status !== "borrador") ir("/admin/cargar", { error: "Solo se puede descartar un lote que todavía no fue publicado." });
  await q("UPDATE documents SET status='descartado' WHERE batch_id=$1", [batchId]);
  await q("UPDATE batches SET status='descartado' WHERE id=$1", [batchId]);
  await audit({ ...(await reqCtx()), user: actor }, "lote_descartado", "lote", batchId);
  ir("/admin/cargar", { ok: "Lote descartado." });
}

export async function nuevoDocumento(fd: FormData) {
  const actor = await requireStaff();
  const volver = "/admin/nuevo";
  const tipo = txt(fd, "tipo") as TipoDoc;
  if (!TIPOS[tipo]) ir(volver, { error: "Tipo de documento inválido." });
  const titulo = txt(fd, "titulo") || tipoLabel(tipo);
  const periodo = txt(fd, "periodo") || null;
  if (periodo && !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) ir(volver, { error: "Período inválido." });
  const categoria = tipo === "legajo" ? (CATEGORIAS_LEGAJO.includes(txt(fd, "categoria")) ? txt(fd, "categoria") : "Otros") : null;
  const requiereFirma = fd.get("requiere_firma") === "on";
  const { nombre, bytes } = await leerPdf(fd, "archivo", volver, actor.id);
  try {
    await contarPaginas(bytes);
  } catch {
    ir(volver, { error: "No se pudo leer el PDF. Verificá que no esté dañado ni protegido con contraseña." });
  }
  let destinatarios: Row[];
  if (txt(fd, "alcance") === "todos") destinatarios = await q("SELECT id,nombre,apellido,cuil,email FROM users WHERE role='empleado' AND active");
  else {
    const ids = fd.getAll("dest").map(String).filter(Boolean);
    destinatarios = ids.length ? await q("SELECT id,nombre,apellido,cuil,email FROM users WHERE role='empleado' AND active AND id = ANY($1::text[])", [ids]) : [];
  }
  if (!destinatarios.length) ir(volver, { error: "Elegí al menos un empleado destinatario." });

  const f = await guardarArchivo(nombre, bytes);
  const ctx = { ...(await reqCtx()), user: actor };
  const url = await baseUrl();
  for (const emp of destinatarios) {
    const id = newId();
    const doc = { id, tipo, titulo, periodo, requiere_firma: requiereFirma };
    await q(
      `INSERT INTO documents (id,tipo,categoria,titulo,periodo,user_id,file_id,original_sha256,requiere_firma,status,created_by,published_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())`,
      [id, tipo, categoria, titulo, periodo, emp.id, f.id, f.sha256, requiereFirma, requiereFirma ? "pendiente" : "informativo", actor.id],
    );
    await audit(ctx, "documento_publicado", "documento", id, `${tipoLabel(tipo)}: ${titulo} → ${emp.apellido}, ${emp.nombre} (${emp.cuil}) — SHA-256 ${f.sha256}`);
    await avisarNuevoDocumento(doc, emp, url);
  }
  ir(`/admin/documentos?tipo=${tipo}`, { ok: `Documento publicado para ${destinatarios.length} empleado(s).` });
}

export async function anularDocumento(fd: FormData) {
  const actor = await requireAdmin();
  const id = txt(fd, "id");
  const motivo = txt(fd, "motivo");
  const volver = txt(fd, "volver") || "/admin/documentos";
  if (motivo.length < 5) ir(volver, { error: "Indicá el motivo de la anulación." });
  const d = await q1<Row>("UPDATE documents SET status='anulado', anulado_motivo=$2 WHERE id=$1 AND status IN ('pendiente','informativo') RETURNING id", [id, motivo]);
  if (!d) ir(volver, { error: "Solo se pueden anular documentos que todavía no fueron firmados." });
  await audit({ ...(await reqCtx()), user: actor }, "documento_anulado", "documento", id, motivo);
  ir(volver, { ok: "Documento anulado. Queda en el historial y ya no se le muestra al empleado." });
}

export async function recordar(fd: FormData) {
  const actor = await requireStaff();
  const volver = txt(fd, "volver") || "/admin/documentos";
  const ok = await enviarRecordatorio(txt(fd, "id"), await baseUrl(), { ...(await reqCtx()), user: actor });
  ir(volver, ok ? { ok: "Recordatorio enviado." } : { error: "No se pudo enviar el recordatorio." });
}

export async function recordarTodos(fd: FormData) {
  const actor = await requireStaff();
  const volver = txt(fd, "volver") || "/admin/documentos";
  const pend = await q<Row>("SELECT d.id FROM documents d JOIN users u ON u.id=d.user_id WHERE d.status='pendiente' AND u.active");
  const url = await baseUrl();
  const ctx = { ...(await reqCtx()), user: actor };
  let n = 0;
  for (const d of pend) if (await enviarRecordatorio(d.id, url, ctx)) n++;
  ir(volver, { ok: `Se enviaron ${n} recordatorios.` });
}

export async function guardarConfig(fd: FormData) {
  const actor = await requireAdmin();
  const cuit = soloDigitos(txt(fd, "cuit"));
  if (cuit && !cuilValido(cuit)) ir("/admin/configuracion", { error: "El CUIT no es válido." });
  const dias = Math.max(0, Math.min(30, Number(txt(fd, "recordatorio_dias")) || 0));
  await setSetting("razon_social", txt(fd, "razon_social") || "Antiplaga Norte SRL");
  await setSetting("cuit", cuit);
  await setSetting("domicilio", txt(fd, "domicilio"));
  await setSetting("recordatorio_dias", String(dias));
  await audit({ ...(await reqCtx()), user: actor }, "configuracion", "configuracion", null, `Razón social, CUIT, domicilio, recordatorios cada ${dias} días`);
  ir("/admin/configuracion", { ok: "Configuración guardada." });
}

export async function probarCorreo() {
  const actor = await requireAdmin();
  const ok = await enviarMail({ to: actor.email, subject: "Prueba de correo del portal", text: `Hola ${actor.nombre}:\n\nSi estás leyendo este mensaje, el envío de correos del portal funciona correctamente.` });
  ir("/admin/configuracion", ok
    ? { ok: modoDemo() ? "Modo demostración: el correo no salió, quedó registrado abajo." : `Correo de prueba enviado a ${actor.email}.` }
    : { error: "El envío falló. Revisá los datos SMTP; el detalle figura en el registro de correos." });
}
