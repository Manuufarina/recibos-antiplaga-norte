"use server";

import { q, q1, Row } from "@/lib/db";
import { USER_COLS, reqCtx, requireAdmin, requireStaff } from "@/lib/auth";
import { enviarActivacion } from "@/lib/activacion";
import { audit } from "@/lib/audit";
import { newId } from "@/lib/crypto";
import { cuilValido, soloDigitos } from "@/lib/util";
import { ir, txt } from "@/lib/nav";

function datos(fd: FormData) {
  return {
    cuil: soloDigitos(txt(fd, "cuil")),
    nombre: txt(fd, "nombre"),
    apellido: txt(fd, "apellido"),
    email: txt(fd, "email").toLowerCase(),
    legajo: txt(fd, "legajo") || null,
    puesto: txt(fd, "puesto") || null,
    fecha_ingreso: txt(fd, "fecha_ingreso") || null,
  };
}

function validar(d: ReturnType<typeof datos>): string | null {
  if (!d.nombre || !d.apellido) return "Completá nombre y apellido.";
  if (!cuilValido(d.cuil)) return "El CUIL no es válido (revisá los 11 dígitos).";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) return "El correo electrónico no es válido. Es necesario para los avisos y el código de firma.";
  return null;
}

export async function crearEmpleado(fd: FormData) {
  const actor = await requireStaff();
  const d = datos(fd);
  const err = validar(d);
  if (err) ir("/admin/empleados", { error: err });
  if (await q1("SELECT 1 AS x FROM users WHERE cuil=$1", [d.cuil])) ir("/admin/empleados", { error: "Ya existe un usuario con ese CUIL." });
  const id = newId();
  await q("INSERT INTO users (id,cuil,role,nombre,apellido,email,legajo,puesto,fecha_ingreso) VALUES ($1,$2,'empleado',$3,$4,$5,$6,$7,$8)", [
    id, d.cuil, d.nombre, d.apellido, d.email, d.legajo, d.puesto, d.fecha_ingreso,
  ]);
  await audit({ ...(await reqCtx()), user: actor }, "usuario_creado", "usuario", id, `Empleado ${d.apellido}, ${d.nombre} (${d.cuil})`);
  const extra = await enviarActivacion({ id, ...d }, actor);
  ir("/admin/empleados", { ok: `Empleado creado. Se le envió el enlace de activación por correo.${extra}` });
}

export async function importarEmpleados(fd: FormData) {
  const actor = await requireStaff();
  const lineas = String(fd.get("csv") ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let creados = 0;
  const errores: string[] = [];
  for (const [i, linea] of lineas.entries()) {
    const c = linea.split(/[;\t]/).map((x) => x.trim());
    if (i === 0 && /apellido/i.test(c[0] ?? "")) continue;
    const d = { apellido: c[0] ?? "", nombre: c[1] ?? "", cuil: soloDigitos(c[2]), email: (c[3] ?? "").toLowerCase(), legajo: c[4] || null, puesto: c[5] || null, fecha_ingreso: c[6] || null };
    const err = validar(d);
    if (err) { errores.push(`Línea ${i + 1}: ${err}`); continue; }
    if (await q1("SELECT 1 AS x FROM users WHERE cuil=$1", [d.cuil])) { errores.push(`Línea ${i + 1}: el CUIL ya existe.`); continue; }
    const id = newId();
    await q("INSERT INTO users (id,cuil,role,nombre,apellido,email,legajo,puesto,fecha_ingreso) VALUES ($1,$2,'empleado',$3,$4,$5,$6,$7,$8)", [
      id, d.cuil, d.nombre, d.apellido, d.email, d.legajo, d.puesto, d.fecha_ingreso,
    ]);
    await audit({ ...(await reqCtx()), user: actor }, "usuario_creado", "usuario", id, `Empleado ${d.apellido}, ${d.nombre} (${d.cuil}) — importación`);
    await enviarActivacion({ id, ...d }, actor);
    creados++;
  }
  const msg = `Se crearon ${creados} empleados.` + (errores.length ? ` No se importaron ${errores.length}: ${errores.slice(0, 5).join(" ")}` : "");
  ir("/admin/empleados", errores.length && !creados ? { error: msg } : { ok: msg });
}

export async function editarEmpleado(fd: FormData) {
  const actor = await requireStaff();
  const id = txt(fd, "id");
  const d = datos(fd);
  const u = await q1<Row>(`SELECT ${USER_COLS},(password_hash IS NOT NULL) AS activado FROM users WHERE id=$1 AND role='empleado'`, [id]);
  if (!u) ir("/admin/empleados", { error: "Empleado inexistente." });
  d.cuil = u.cuil; // el CUIL identifica al firmante y no se modifica
  const err = validar(d);
  if (err) ir(`/admin/empleados/${id}`, { error: err });
  await q("UPDATE users SET nombre=$2,apellido=$3,email=$4,legajo=$5,puesto=$6,fecha_ingreso=$7 WHERE id=$1", [id, d.nombre, d.apellido, d.email, d.legajo, d.puesto, d.fecha_ingreso]);
  const cambios = u.email !== d.email ? `Correo: ${u.email} → ${d.email}` : "Datos personales";
  await audit({ ...(await reqCtx()), user: actor }, "usuario_editado", "usuario", id, cambios);
  // Si todavía no activó su cuenta y cambió el correo (o no tenía), se le envía el enlace de activación.
  let extra = "";
  if (!u.activado && u.active && u.email !== d.email) extra = " Se le envió el enlace de activación." + (await enviarActivacion({ ...u, ...d, id }, actor));
  ir(`/admin/empleados/${id}`, { ok: `Datos guardados.${extra}` });
}

export async function cambiarEstadoUsuario(fd: FormData) {
  const actor = await requireAdmin();
  const id = txt(fd, "id");
  const volver = txt(fd, "volver") || "/admin/empleados";
  if (id === actor.id) ir(volver, { error: "No podés desactivar tu propio usuario." });
  const u = await q1<Row>("UPDATE users SET active = NOT active WHERE id=$1 RETURNING active,apellido,nombre", [id]);
  if (!u) ir(volver, { error: "Usuario inexistente." });
  await audit({ ...(await reqCtx()), user: actor }, "usuario_estado", "usuario", id, u.active ? "Activado" : "Desactivado");
  ir(volver, { ok: `${u.apellido}, ${u.nombre}: ${u.active ? "activado" : "desactivado"}.` });
}

export async function reenviarActivacion(fd: FormData) {
  const actor = await requireStaff();
  const id = txt(fd, "id");
  const volver = txt(fd, "volver") || "/admin/empleados";
  const u = await q1<Row>(`SELECT ${USER_COLS} FROM users WHERE id=$1 AND active`, [id]);
  if (!u) ir(volver, { error: "Usuario inexistente o inactivo." });
  if (!u.email) ir(volver, { error: "Primero cargá el correo electrónico del empleado." });
  if (u.role !== "empleado" && actor.role !== "admin") ir(volver, { error: "Esa acción es solo para administradores." });
  const extra = await enviarActivacion(u, actor);
  ir(volver, { ok: `Enlace enviado a ${u.email}.${extra}` });
}

export async function crearUsuarioStaff(fd: FormData) {
  const actor = await requireAdmin();
  const d = datos(fd);
  const role = txt(fd, "role") === "admin" ? "admin" : "operador";
  const err = validar(d);
  if (err) ir("/admin/usuarios", { error: err });
  if (await q1("SELECT 1 AS x FROM users WHERE cuil=$1", [d.cuil])) ir("/admin/usuarios", { error: "Ya existe un usuario con ese CUIL." });
  const id = newId();
  await q("INSERT INTO users (id,cuil,role,nombre,apellido,email) VALUES ($1,$2,$3,$4,$5,$6)", [id, d.cuil, role, d.nombre, d.apellido, d.email]);
  await audit({ ...(await reqCtx()), user: actor }, "usuario_creado", "usuario", id, `Rol ${role}: ${d.apellido}, ${d.nombre} (${d.cuil})`);
  const extra = await enviarActivacion({ id, ...d }, actor);
  ir("/admin/usuarios", { ok: `Usuario creado. Se le envió el enlace de activación.${extra}` });
}
