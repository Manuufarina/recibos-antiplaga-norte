import { q } from "./db";
import type { User } from "./auth";

/**
 * Registro de auditoría encadenado: cada asiento guarda el hash del anterior,
 * de modo que cualquier alteración posterior queda en evidencia.
 */
export async function audit(
  ctx: { user?: Pick<User, "id" | "cuil" | "nombre" | "apellido"> | null; ip?: string; ua?: string },
  action: string,
  entity: string | null = null,
  entityId: string | null = null,
  detail: string | null = null,
): Promise<void> {
  const at = new Date().toISOString();
  const actor = ctx.user ? `${ctx.user.apellido}, ${ctx.user.nombre} (${ctx.user.cuil})` : "sistema";
  const payload = [at, ctx.user?.id ?? "", actor, action, entity ?? "", entityId ?? "", ctx.ip ?? "", detail ?? ""].join("|");
  await q(
    `INSERT INTO audit (at,user_id,actor,action,entity,entity_id,ip,user_agent,detail,prev_hash,hash)
     SELECT $1::text,$2::text,$3::text,$4::text,$5::text,$6::text,$7::text,$8::text,$9::text, p.h, encode(sha256(convert_to(p.h || '|' || $10::text, 'UTF8')), 'hex')
     FROM (SELECT coalesce((SELECT hash FROM audit ORDER BY seq DESC LIMIT 1), '') AS h) p`,
    [at, ctx.user?.id ?? null, actor, action, entity, entityId, ctx.ip ?? null, ctx.ua ?? null, detail, payload],
  );
}

export function payloadDe(r: { at: string; user_id: string | null; actor: string | null; action: string; entity: string | null; entity_id: string | null; ip: string | null; detail: string | null }): string {
  return [r.at, r.user_id ?? "", r.actor ?? "", r.action, r.entity ?? "", r.entity_id ?? "", r.ip ?? "", r.detail ?? ""].join("|");
}

export const ACCIONES: Record<string, string> = {
  login_ok: "Ingreso al sistema",
  login_fallido: "Intento de ingreso fallido",
  logout: "Cierre de sesión",
  clave_cambiada: "Cambio de contraseña",
  clave_establecida: "Contraseña establecida por enlace",
  reset_solicitado: "Solicitud de recuperación de contraseña",
  adhesion_aceptada: "Adhesión al sistema de firma electrónica",
  usuario_creado: "Alta de usuario",
  usuario_editado: "Edición de usuario",
  usuario_estado: "Activación / desactivación de usuario",
  activacion_enviada: "Envío de enlace de activación",
  lote_cargado: "Carga de PDF masivo",
  lote_asignado: "Asignación de páginas del lote",
  lote_publicado: "Publicación de lote",
  lote_descartado: "Lote descartado",
  documento_publicado: "Documento publicado",
  documento_visto: "Documento abierto por el empleado",
  documento_descargado: "Descarga de documento",
  codigo_enviado: "Envío de código de firma",
  codigo_invalido: "Código de firma inválido",
  documento_firmado: "Documento firmado",
  documento_anulado: "Documento anulado",
  recordatorio_enviado: "Recordatorio enviado",
  configuracion: "Cambio de configuración",
  exportacion: "Exportación de datos",
};
