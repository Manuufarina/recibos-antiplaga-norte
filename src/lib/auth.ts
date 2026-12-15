import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { q, q1 } from "./db";
import { sha256hex, tokenAleatorio } from "./crypto";

export type Role = "admin" | "operador" | "empleado";
export type User = {
  id: string;
  cuil: string;
  role: Role;
  nombre: string;
  apellido: string;
  email: string | null;
  legajo: string | null;
  puesto: string | null;
  fecha_ingreso: string | null;
  must_change: boolean;
  active: boolean;
  adhesion_at: Date | null;
  last_login: Date | null;
};

const COOKIE = "sesion";
const HORAS = 8;
export const USER_COLS =
  "id,cuil,role,nombre,apellido,email,legajo,puesto,fecha_ingreso,must_change,active,adhesion_at,last_login";

function secreto(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.VERCEL) throw new Error("Falta configurar SESSION_SECRET (mínimo 32 caracteres).");
    return new TextEncoder().encode("solo-para-desarrollo-local-no-usar-en-produccion");
  }
  return new TextEncoder().encode(s);
}

export async function hashClave(p: string): Promise<string> {
  return bcrypt.hash(p, 10);
}
export async function compararClave(p: string, h: string | null): Promise<boolean> {
  if (!h) return false;
  return bcrypt.compare(p, h);
}

export async function crearSesion(userId: string): Promise<void> {
  const jwt = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${HORAS}h`)
    .sign(secreto());
  (await cookies()).set(COOKIE, jwt, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && !process.env.INSECURE_COOKIE,
    path: "/",
    maxAge: HORAS * 3600,
  });
}

export async function cerrarSesion(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

export async function getUser(): Promise<User | null> {
  const c = (await cookies()).get(COOKIE)?.value;
  if (!c) return null;
  try {
    const { payload } = await jwtVerify(c, secreto());
    const u = await q1<User>(`SELECT ${USER_COLS} FROM users WHERE id=$1`, [String(payload.uid)]);
    if (!u || !u.active) return null;
    return u;
  } catch {
    return null;
  }
}

export function inicioDe(u: User): string {
  return u.role === "empleado" ? "/mis-documentos" : "/admin";
}

/** Usuario con sesión; fuerza cambio de clave y adhesión antes de seguir. */
export async function requireUser(opts: { permitirPendientes?: boolean } = {}): Promise<User> {
  const u = await getUser();
  if (!u) redirect("/login");
  if (!opts.permitirPendientes) {
    if (u.must_change) redirect("/cambiar-clave");
    if (u.role === "empleado" && !u.adhesion_at) redirect("/adhesion");
  }
  return u;
}
export async function requireEmpleado(): Promise<User> {
  const u = await requireUser();
  if (u.role !== "empleado") redirect("/admin");
  return u;
}
export async function requireStaff(): Promise<User> {
  const u = await requireUser();
  if (u.role === "empleado") redirect("/mis-documentos");
  return u;
}
export async function requireAdmin(): Promise<User> {
  const u = await requireStaff();
  if (u.role !== "admin") redirect("/admin?error=" + encodeURIComponent("Esa acción es solo para administradores."));
  return u;
}

export async function reqCtx(): Promise<{ ip: string; ua: string }> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "desconocida";
  return { ip, ua: (h.get("user-agent") || "").slice(0, 300) };
}

export async function baseUrl(): Promise<string> {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function crearToken(userId: string, kind: "activacion" | "reset", horas: number): Promise<string> {
  const t = tokenAleatorio();
  await q("INSERT INTO tokens (token_hash,user_id,kind,expires_at) VALUES ($1,$2,$3, now() + ($4 || ' hours')::interval)", [
    sha256hex(t),
    userId,
    kind,
    String(horas),
  ]);
  return t;
}

export async function tokenVigente(t: string): Promise<{ user_id: string; kind: string } | null> {
  return q1("SELECT user_id,kind FROM tokens WHERE token_hash=$1 AND used_at IS NULL AND expires_at > now()", [sha256hex(t)]);
}
