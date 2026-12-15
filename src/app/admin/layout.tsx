import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { empresa } from "@/lib/db";
import { Encabezado } from "@/components/ui";
import { modoDemo } from "@/lib/mail";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireStaff();
  const emp = await empresa();
  const links: [string, string][] = [
    ["/admin", "Inicio"],
    ["/admin/cargar", "Cargar recibos"],
    ["/admin/nuevo", "Nuevo documento"],
    ["/admin/documentos", "Seguimiento"],
    ["/admin/empleados", "Empleados"],
    ["/admin/auditoria", "Auditoría"],
  ];
  if (u.role === "admin") links.push(["/admin/usuarios", "Usuarios"], ["/admin/configuracion", "Configuración"]);
  return (
    <>
      <Encabezado user={u} razon={emp.razon}>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pb-2 text-sm">
          {links.map(([href, label]) => (
            <Link key={href} href={href} className="whitespace-nowrap rounded-md px-3 py-1.5 font-medium text-stone-700 hover:bg-brand-soft hover:text-brand">{label}</Link>
          ))}
        </nav>
      </Encabezado>
      {modoDemo() && (
        <div className="bg-amber-100 px-4 py-2 text-center text-xs text-amber-900">Modo demostración: el correo saliente no está configurado. Los avisos no se envían; quedan registrados en Configuración.</div>
      )}
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </>
  );
}
