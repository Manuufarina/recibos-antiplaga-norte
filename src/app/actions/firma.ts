"use server";

import { q, q1, Row, empresa } from "@/lib/db";
import { baseUrl, getUser, reqCtx } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { enviarMail, modoDemo } from "@/lib/mail";
import { codigoNumerico, codigoVerificacion, newId, sha256hex } from "@/lib/crypto";
import { firmarPdf } from "@/lib/pdf";
import { descripcionDoc, guardarArchivo, leerArchivo } from "@/lib/docs";
import { TIPOS, TZ, TipoDoc, fmtPeriodo, tipoLabel } from "@/lib/util";

type Res = { ok: boolean; error?: string; demoCodigo?: string; email?: string };

async function empleadoActual() {
  const u = await getUser();
  if (!u || u.role !== "empleado" || u.must_change || !u.adhesion_at) return null;
  return u;
}

function ocultar(email: string): string {
  const [a, b] = email.split("@");
  return `${a.slice(0, 2)}${"*".repeat(Math.max(1, a.length - 2))}@${b}`;
}

export async function solicitarCodigo(docId: string): Promise<Res> {
  const u = await empleadoActual();
  if (!u) return { ok: false, error: "Tu sesión venció. Volvé a ingresar." };
  if (!u.email) return { ok: false, error: "No tenés un correo registrado. Pedile a la administración que lo cargue." };
  const d = await q1<Row>("SELECT id,tipo,titulo,periodo FROM documents WHERE id=$1 AND user_id=$2 AND status='pendiente'", [docId, u.id]);
  if (!d) return { ok: false, error: "El documento no está disponible para firmar." };
  const rec = await q1<Row>(
    `SELECT count(*) FILTER (WHERE created_at > now() - interval '45 seconds')::int AS ult,
            count(*) FILTER (WHERE created_at > now() - interval '1 hour')::int AS hora FROM otps WHERE user_id=$1`,
    [u.id],
  );
  if (rec!.ult > 0) return { ok: false, error: "Ya te enviamos un código hace instantes. Esperá un minuto antes de pedir otro." };
  if (rec!.hora >= 10) return { ok: false, error: "Pediste demasiados códigos. Probá de nuevo más tarde." };
  const code = codigoNumerico();
  await q("UPDATE otps SET used_at=now() WHERE user_id=$1 AND document_id=$2 AND used_at IS NULL", [u.id, docId]);
  await q("INSERT INTO otps (id,user_id,document_id,code_hash,expires_at) VALUES ($1,$2,$3,$4, now() + interval '10 minutes')", [newId(), u.id, docId, sha256hex(`${docId}:${code}`)]);
  const enviado = await enviarMail({
    to: u.email,
    subject: "Tu código de firma",
    text: `Hola ${u.nombre}:\n\nTu código para firmar "${descripcionDoc(d as never)}" es:\n\n${code}\n\nVence en 10 minutos. No lo compartas con nadie.`,
    reservado: true,
  });
  await audit({ ...(await reqCtx()), user: u }, "codigo_enviado", "documento", docId, ocultar(u.email));
  if (!enviado) return { ok: false, error: "No pudimos enviar el código por correo. Avisale a la administración." };
  return { ok: true, email: ocultar(u.email), demoCodigo: modoDemo() ? code : undefined };
}

export async function firmar(input: { docId: string; conformidad: string; observacion: string; firma: string; codigo: string }): Promise<Res> {
  const u = await empleadoActual();
  if (!u) return { ok: false, error: "Tu sesión venció. Volvé a ingresar." };
  const ctx = { ...(await reqCtx()), user: u };
  const d = await q1<Row>("SELECT * FROM documents WHERE id=$1 AND user_id=$2 AND status='pendiente'", [input.docId, u.id]);
  if (!d) return { ok: false, error: "El documento no está disponible para firmar." };

  const admiteDisconf = TIPOS[d.tipo as TipoDoc]?.disconformidad ?? false;
  const conformidad: "conforme" | "disconforme" | "notificado" = !admiteDisconf ? "notificado" : input.conformidad === "disconforme" ? "disconforme" : "conforme";
  const observacion = (input.observacion || "").trim().slice(0, 1000);
  if (conformidad === "disconforme" && observacion.length < 5) return { ok: false, error: "Para firmar en disconformidad tenés que escribir el motivo." };

  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(input.firma || "");
  if (!m) return { ok: false, error: "Dibujá tu firma antes de continuar." };
  const png = Buffer.from(m[1], "base64");
  if (png.length < 600 || png.length > 600_000) return { ok: false, error: "La firma dibujada no es válida. Borrala y volvé a firmar." };

  const otp = await q1<Row>("SELECT id,code_hash,attempts FROM otps WHERE user_id=$1 AND document_id=$2 AND used_at IS NULL AND expires_at > now() ORDER BY created_at DESC LIMIT 1", [u.id, d.id]);
  if (!otp) return { ok: false, error: "El código venció. Pedí uno nuevo." };
  if (otp.attempts >= 5) return { ok: false, error: "Demasiados intentos con este código. Pedí uno nuevo." };
  if (otp.code_hash !== sha256hex(`${d.id}:${(input.codigo || "").replace(/\D/g, "")}`)) {
    await q("UPDATE otps SET attempts=attempts+1 WHERE id=$1", [otp.id]);
    await audit(ctx, "codigo_invalido", "documento", d.id);
    return { ok: false, error: "El código no es correcto." };
  }

  const original = await leerArchivo(d.file_id);
  if (!original) return { ok: false, error: "No se encontró el archivo original." };
  if (original.sha256 !== d.original_sha256 || sha256hex(original.data) !== d.original_sha256) return { ok: false, error: "El archivo original no supera el control de integridad. Avisale a la administración." };

  const nuevoEstado = conformidad === "disconforme" ? "disconforme" : "firmado";
  const tomado = await q1<Row>("UPDATE documents SET status=$2, signed_at=now() WHERE id=$1 AND status='pendiente' RETURNING signed_at", [d.id, nuevoEstado]);
  if (!tomado) return { ok: false, error: "El documento ya fue firmado." };

  try {
    const ahora = new Date(tomado.signed_at);
    const fecha = new Intl.DateTimeFormat("es-AR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(ahora);
    const codigo = codigoVerificacion();
    const url = await baseUrl();
    const emp = await empresa();
    const firmado = await firmarPdf(original.data, {
      empresa: emp,
      documento: `${tipoLabel(d.tipo)}${d.titulo !== tipoLabel(d.tipo) ? ` — ${d.titulo}` : ""}`,
      periodo: d.periodo ? fmtPeriodo(d.periodo) : "",
      firmante: `${u.apellido}, ${u.nombre}`,
      cuil: u.cuil,
      fecha,
      ip: ctx.ip,
      userAgent: ctx.ua,
      conformidad,
      observacion,
      hashOriginal: d.original_sha256,
      codigo,
      urlVerificacion: `${url}/verificar/${codigo}`,
      firmaPng: png,
    });
    const f = await guardarArchivo(`firmado_${d.tipo}_${d.periodo ?? ""}_${u.cuil}.pdf`, firmado);
    await q(
      `INSERT INTO signatures (id,document_id,user_id,conformidad,observacion,firma_png,ip,user_agent,codigo,original_sha256,signed_sha256,signed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [newId(), d.id, u.id, conformidad, observacion || null, png, ctx.ip, ctx.ua, codigo, d.original_sha256, f.sha256, ahora],
    );
    await q("UPDATE documents SET signed_file_id=$2 WHERE id=$1", [d.id, f.id]);
    await q("UPDATE otps SET used_at=now() WHERE id=$1", [otp.id]);
    await audit(ctx, "documento_firmado", "documento", d.id, `${conformidad.toUpperCase()}${observacion ? ` — Observación: ${observacion}` : ""} — Verificación ${codigo} — SHA-256 original ${d.original_sha256} — SHA-256 firmado ${f.sha256}`);

    await enviarMail({
      to: u.email,
      subject: `Firma registrada: ${descripcionDoc(d as never)}`,
      text: `Hola ${u.nombre}:\n\nRegistramos tu firma del documento "${descripcionDoc(d as never)}" el ${fecha}.\n\nCódigo de verificación: ${codigo}\n\nPodés descargar tu copia firmada cuando quieras desde el portal:\n${url}/mis-documentos`,
    });
    if (conformidad === "disconforme") {
      const admins = await q<Row>("SELECT email FROM users WHERE role='admin' AND active AND email IS NOT NULL");
      for (const a of admins) {
        await enviarMail({
          to: a.email,
          subject: `Firma en disconformidad: ${u.apellido}, ${u.nombre}`,
          text: `${u.apellido}, ${u.nombre} (CUIL ${u.cuil}) firmó en disconformidad "${descripcionDoc(d as never)}".\n\nObservación:\n${observacion}\n\nVer en el panel:\n${url}/admin/documentos?estado=disconforme`,
        });
      }
    }
    return { ok: true };
  } catch (e) {
    console.error("Error al firmar", e);
    await q("UPDATE documents SET status='pendiente', signed_at=NULL WHERE id=$1 AND signed_file_id IS NULL", [d.id]);
    await q("DELETE FROM signatures WHERE document_id=$1", [d.id]);
    return { ok: false, error: "No se pudo generar el documento firmado. Probá de nuevo." };
  }
}
