import Link from "next/link";
import { cambiarClave } from "@/app/actions/auth";
import { inicioDe, requireUser } from "@/lib/auth";
import { CajaCentral, Flash, SP } from "@/components/ui";

export default async function CambiarClave({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const u = await requireUser({ permitirPendientes: true });
  return (
    <CajaCentral titulo="Cambiar contraseña">
      <Flash sp={sp} />
      {u.must_change && <p className="mb-4 text-sm text-stone-600">Antes de continuar tenés que elegir una contraseña nueva.</p>}
      <form action={cambiarClave} className="space-y-4">
        <div>
          <label className="label" htmlFor="actual">Contraseña actual</label>
          <input id="actual" name="actual" type="password" autoComplete="current-password" required className="input" />
        </div>
        <div>
          <label className="label" htmlFor="nueva">Contraseña nueva</label>
          <input id="nueva" name="nueva" type="password" autoComplete="new-password" required minLength={8} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="repetir">Repetir contraseña nueva</label>
          <input id="repetir" name="repetir" type="password" autoComplete="new-password" required minLength={8} className="input" />
        </div>
        <button className="btn w-full">Guardar</button>
      </form>
      {!u.must_change && <p className="mt-4 text-sm"><Link className="link" href={inicioDe(u)}>Volver</Link></p>}
    </CajaCentral>
  );
}
