import { redirect } from "next/navigation";
import { configurarInicial } from "@/app/actions/auth";
import { q1 } from "@/lib/db";
import { CajaCentral, Flash, SP } from "@/components/ui";

export default async function Setup({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  if (await q1("SELECT 1 AS x FROM users WHERE role='admin' LIMIT 1")) redirect("/login");
  return (
    <CajaCentral titulo="Instalación inicial">
      <Flash sp={sp} />
      <p className="mb-4 text-sm text-stone-600">Creá el usuario administrador. Esta pantalla deja de estar disponible una vez creado.</p>
      <form action={configurarInicial} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="nombre">Nombre</label><input id="nombre" name="nombre" required className="input" /></div>
          <div><label className="label" htmlFor="apellido">Apellido</label><input id="apellido" name="apellido" required className="input" /></div>
        </div>
        <div><label className="label" htmlFor="cuil">CUIL o CUIT (será tu usuario)</label><input id="cuil" name="cuil" inputMode="numeric" required className="input" /></div>
        <div><label className="label" htmlFor="email">Correo electrónico</label><input id="email" name="email" type="email" required className="input" /></div>
        <div><label className="label" htmlFor="clave">Contraseña</label><input id="clave" name="clave" type="password" autoComplete="new-password" required minLength={8} className="input" /></div>
        {process.env.SETUP_KEY && (
          <div><label className="label" htmlFor="setup_key">Clave de instalación</label><input id="setup_key" name="setup_key" type="password" required className="input" /></div>
        )}
        <button className="btn w-full">Crear administrador</button>
      </form>
    </CajaCentral>
  );
}
