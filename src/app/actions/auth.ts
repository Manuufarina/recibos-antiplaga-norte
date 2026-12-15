"use server";

import { q, q1, Row } from "@/lib/db";
import {
  USER_COLS, User, baseUrl, cerrarSesion, compararClave, crearSesion, crearToken, getUser, hashClave, inicioDe, reqCtx, requireUser, tokenVigente,
} from "@/lib/auth";
import { audit } from "@/lib/audit";
import { enviarMail } from "@/lib/mail";
import { newId, sha256hex } from "@/lib/crypto";
import { claveValida, cuilValido, soloDigitos } from "@/lib/util";
import { ir, txt } from "@/lib/nav";

const MAX_INTENTOS = 5;

export async function login(fd: FormData) {
  const cuil = soloDigitos(txt(fd, "cuil"));
  const clave = String(fd.get("clave") ?? "");
  const ctx = await reqCtx();
  const generico = "CUIL o contraseña incorrectos.";
  const u = await q1<Row>(`SELECT ${USER_COLS},password_hash,failed_attempts,locked_until FROM users WHERE cuil=$1`, [cuil]);
  if (!u || !u.active) {
    await audit(ctx, "login_fallido", "usuario", null, `CUIL ${cuil}`);
    ir("/login", { error: generico });
  }
  if (u.locked_until && new Date(u.locked_until) > new Date()) {
    ir("/login", { error: "Cuenta bloqueada temporalmente por intentos fallidos. Probá de nuevo en 15 minutos." });
  }
  if (!(await compararClave(clave, u.password_hash))) {
    const n = u.failed_attempts + 1;
    await q("UPDATE users SET failed_attempts=$2, locked_until=CASE WHEN $2 >= $3 THEN now() + interval '15 minutes' ELSE NULL END WHERE id=$1", [u.id, n, MAX_INTENTOS]);
    await audit({ ...ctx, user: u as User }, "login_fallido", "usuario", u.id, `Intento ${n}`);
    ir("/login", { error: generico });
  }
  await q("UPDATE users SET failed_attempts=0, locked_until=NULL, last_login=now() WHERE id=$1", [u.id]);
  await crearSesion(u.id);
  await audit({ ...ctx, user: u as User }, "login_ok", "usuario", u.id);
  ir(u.must_change ? "/cambiar-clave" : u.role === "empleado" && !u.adhesion_at ? "/adhesion" : inicioDe(u as User));
}

export async function logout() {
  const u = await getUser();
  if (u) await audit({ ...(await reqCtx()), user: u }, "logout", "usuario", u.id);
  await cerrarSesion();
  ir("/login");
}

export async function cambiarClave(fd: FormData) {
  const u = await requireUser({ permitirPendientes: true });
  const actual = String(fd.get("actual") ?? "");
  const nueva = String(fd.get("nueva") ?? "");
  const repetir = String(fd.get("repetir") ?? "");
  const row = await q1<Row>("SELECT password_hash FROM users WHERE id=$1", [u.id]);
  if (!(await compararClave(actual, row?.password_hash))) ir("/cambiar-clave", { error: "La contraseña actual no es correcta." });
  if (nueva !== repetir) ir("/cambiar-clave", { error: "Las contraseñas nuevas no coinciden." });
  const err = claveValida(nueva);
  if (err) ir("/cambiar-clave", { error: err });
  await q("UPDATE users SET password_hash=$2, must_change=false WHERE id=$1", [u.id, await hashClave(nueva)]);
  await audit({ ...(await reqCtx()), user: u }, "clave_cambiada", "usuario", u.id);
  ir(inicioDe(u), { ok: "Contraseña actualizada." });
}

export async function solicitarReset(fd: FormData) {
  const cuil = soloDigitos(txt(fd, "cuil"));
  const u = await q1<Row>(`SELECT ${USER_COLS} FROM users WHERE cuil=$1 AND active`, [cuil]);
  if (u?.email) {
    const t = await crearToken(u.id, "reset", 1);
    const url = `${await baseUrl()}/clave/${t}`;
    await enviarMail({
      to: u.email,
      subject: "Recuperación de contraseña",
      text: `Hola ${u.nombre}:\n\nPara elegir una contraseña nueva ingresá a este enlace (válido por 1 hora):\n${url}\n\nSi no lo pediste, ignorá este mensaje.`,
      reservado: true,
    });
    await audit({ ...(await reqCtx()), user: u as User }, "reset_solicitado", "usuario", u.id);
  }
  ir("/recuperar", { ok: "Si el CUIL está registrado, enviamos un enlace al correo asociado." });
}

export async function establecerClave(fd: FormData) {
  const token = txt(fd, "token");
  const nueva = String(fd.get("nueva") ?? "");
  const repetir = String(fd.get("repetir") ?? "");
  const t = await tokenVigente(token);
  if (!t) ir("/login", { error: "El enlace venció o ya fue usado. Pedí uno nuevo." });
  if (nueva !== repetir) ir(`/clave/${token}`, { error: "Las contraseñas no coinciden." });
  const err = claveValida(nueva);
  if (err) ir(`/clave/${token}`, { error: err });
  await q("UPDATE users SET password_hash=$2, must_change=false, failed_attempts=0, locked_until=NULL WHERE id=$1", [t.user_id, await hashClave(nueva)]);
  await q("UPDATE tokens SET used_at=now() WHERE token_hash=$1", [sha256hex(token)]);
  const u = await q1<User>(`SELECT ${USER_COLS} FROM users WHERE id=$1`, [t.user_id]);
  await audit({ ...(await reqCtx()), user: u }, "clave_establecida", "usuario", t.user_id, t.kind);
  ir("/login", { ok: "Contraseña guardada. Ya podés ingresar." });
}

export async function aceptarAdhesion(fd: FormData) {
  const u = await requireUser({ permitirPendientes: true });
  if (fd.get("acepto") !== "on") ir("/adhesion", { error: "Para continuar tenés que marcar la casilla de aceptación." });
  const ctx = await reqCtx();
  await q("UPDATE users SET adhesion_at=now(), adhesion_ip=$2 WHERE id=$1 AND adhesion_at IS NULL", [u.id, ctx.ip]);
  await audit({ ...ctx, user: u }, "adhesion_aceptada", "usuario", u.id, `Correo de notificaciones: ${u.email ?? "-"}`);
  ir("/mis-documentos", { ok: "Adhesión registrada." });
}

/** Alta del primer administrador. Solo funciona mientras no exista ninguno. */
export async function configurarInicial(fd: FormData) {
  const hay = await q1<Row>("SELECT 1 AS x FROM users WHERE role='admin' LIMIT 1");
  if (hay) ir("/login");
  if (process.env.SETUP_KEY && txt(fd, "setup_key") !== process.env.SETUP_KEY) ir("/setup", { error: "Clave de instalación incorrecta." });
  const cuil = soloDigitos(txt(fd, "cuil"));
  const clave = String(fd.get("clave") ?? "");
  if (!cuilValido(cuil)) ir("/setup", { error: "El CUIL/CUIT no es válido." });
  const err = claveValida(clave);
  if (err) ir("/setup", { error: err });
  if (!txt(fd, "nombre") || !txt(fd, "apellido") || !txt(fd, "email")) ir("/setup", { error: "Completá todos los campos." });
  const id = newId();
  await q("INSERT INTO users (id,cuil,role,nombre,apellido,email,password_hash) VALUES ($1,$2,'admin',$3,$4,$5,$6)", [
    id, cuil, txt(fd, "nombre"), txt(fd, "apellido"), txt(fd, "email"), await hashClave(clave),
  ]);
  await audit({ ...(await reqCtx()), user: { id, cuil, nombre: txt(fd, "nombre"), apellido: txt(fd, "apellido") } }, "usuario_creado", "usuario", id, "Administrador inicial");
  ir("/login", { ok: "Administrador creado. Ingresá con tu CUIL y contraseña." });
}
