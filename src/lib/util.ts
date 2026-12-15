export const TZ = "America/Argentina/Buenos_Aires";

export function soloDigitos(s: unknown): string {
  return String(s ?? "").replace(/\D/g, "");
}

export function cuilValido(c: string): boolean {
  if (!/^\d{11}$/.test(c)) return false;
  const m = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  let s = 0;
  for (let i = 0; i < 10; i++) s += Number(c[i]) * m[i];
  let d = 11 - (s % 11);
  if (d === 11) d = 0;
  if (d === 10) return false;
  return d === Number(c[10]);
}

export function fmtCuil(c: string | null | undefined): string {
  if (!c) return "";
  return c.length === 11 ? `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}` : c;
}

export function fmtFecha(d: Date | string | null | undefined, conHora = true): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(conHora ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  }).format(date);
}

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

export function fmtPeriodo(p: string | null | undefined): string {
  if (!p) return "—";
  const m = /^(\d{4})-(\d{2})$/.exec(p);
  if (!m) return p;
  return `${MESES[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

export function periodoActual(): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).format(new Date());
  return p.slice(0, 7);
}

export type TipoDoc = "recibo" | "sac" | "liquidacion_final" | "vacaciones" | "licencia" | "comunicado" | "reglamento" | "legajo";

export const TIPOS: Record<TipoDoc, { label: string; disconformidad: boolean; periodo: boolean; masivo: boolean }> = {
  recibo: { label: "Recibo de sueldo", disconformidad: true, periodo: true, masivo: true },
  sac: { label: "Aguinaldo (SAC)", disconformidad: true, periodo: true, masivo: true },
  liquidacion_final: { label: "Liquidación final", disconformidad: true, periodo: true, masivo: true },
  vacaciones: { label: "Notificación de vacaciones", disconformidad: true, periodo: false, masivo: false },
  licencia: { label: "Licencia", disconformidad: true, periodo: false, masivo: false },
  comunicado: { label: "Comunicado", disconformidad: false, periodo: false, masivo: false },
  reglamento: { label: "Reglamento", disconformidad: false, periodo: false, masivo: false },
  legajo: { label: "Legajo", disconformidad: false, periodo: false, masivo: false },
};

export const CATEGORIAS_LEGAJO = ["Alta", "Contrato", "Entrega de ropa y EPP", "Documentación personal", "Otros"];

export const ESTADOS: Record<string, { label: string; cls: string }> = {
  borrador: { label: "Borrador", cls: "bg-stone-100 text-stone-700" },
  pendiente: { label: "Pendiente de firma", cls: "bg-amber-100 text-amber-800" },
  firmado: { label: "Firmado", cls: "bg-green-100 text-green-800" },
  disconforme: { label: "Firmado en disconformidad", cls: "bg-orange-100 text-orange-800" },
  informativo: { label: "Sin firma requerida", cls: "bg-sky-100 text-sky-800" },
  anulado: { label: "Anulado", cls: "bg-red-100 text-red-700" },
  descartado: { label: "Descartado", cls: "bg-stone-100 text-stone-500" },
};

export function tipoLabel(t: string): string {
  return (TIPOS as Record<string, { label: string }>)[t]?.label ?? t;
}

export function claveValida(p: string): string | null {
  if (p.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(p) || !/\d/.test(p)) return "La contraseña debe incluir letras y números.";
  return null;
}
