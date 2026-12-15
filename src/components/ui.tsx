import Link from "next/link";
import { logout } from "@/app/actions/auth";
import type { User } from "@/lib/auth";
import { ESTADOS } from "@/lib/util";

export type SP = Promise<Record<string, string | string[] | undefined>>;

export function Flash({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const ok = typeof sp.ok === "string" ? sp.ok : "";
  const error = typeof sp.error === "string" ? sp.error : "";
  if (!ok && !error) return null;
  return (
    <div role="status" className={`mb-4 rounded-md border px-4 py-3 text-sm break-words ${error ? "border-red-200 bg-red-50 text-red-800" : "border-green-200 bg-green-50 text-green-900"}`}>
      {error || ok}
    </div>
  );
}

export function Estado({ s }: { s: string }) {
  const e = ESTADOS[s] ?? { label: s, cls: "bg-stone-100 text-stone-700" };
  return <span className={`badge ${e.cls}`}>{e.label}</span>;
}

export function Marca({ razon = "Antiplaga Norte SRL" }: { razon?: string }) {
  return (
    <div className="leading-tight">
      <div className="text-base font-semibold text-brand">{razon}</div>
      <div className="text-xs text-stone-500">Portal de documentación laboral</div>
    </div>
  );
}

export function Encabezado({ user, razon, children }: { user: User; razon: string; children?: React.ReactNode }) {
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/"><Marca razon={razon} /></Link>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-stone-600 sm:inline">{user.nombre} {user.apellido}</span>
          <Link href="/cambiar-clave" className="link">Contraseña</Link>
          <form action={logout}><button className="btn-sec">Salir</button></form>
        </div>
      </div>
      {children}
    </header>
  );
}

export function CajaCentral({ titulo, children, razon }: { titulo: string; children: React.ReactNode; razon?: string }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-6"><Marca razon={razon} /></div>
      <div className="card">
        <h1 className="h1 mb-4">{titulo}</h1>
        {children}
      </div>
    </main>
  );
}
