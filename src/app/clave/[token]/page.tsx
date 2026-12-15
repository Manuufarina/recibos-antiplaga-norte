import Link from "next/link";
import { establecerClave } from "@/app/actions/auth";
import { tokenVigente } from "@/lib/auth";
import { CajaCentral, Flash, SP } from "@/components/ui";

export default async function Clave({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: SP }) {
  const { token } = await params;
  const sp = await searchParams;
  const t = await tokenVigente(token);
  if (!t) {
    return (
      <CajaCentral titulo="Enlace vencido">
        <p className="text-sm text-stone-600">El enlace venció o ya fue usado.</p>
        <p className="mt-4 text-sm"><Link className="link" href="/recuperar">Pedir un enlace nuevo</Link></p>
      </CajaCentral>
    );
  }
  return (
    <CajaCentral titulo={t.kind === "activacion" ? "Activá tu cuenta" : "Elegí una contraseña nueva"}>
      <Flash sp={sp} />
      <p className="mb-4 text-sm text-stone-600">La contraseña es personal: mínimo 8 caracteres, con letras y números.</p>
      <form action={establecerClave} className="space-y-4">
        <input type="hidden" name="token" value={token} />
        <div>
          <label className="label" htmlFor="nueva">Contraseña nueva</label>
          <input id="nueva" name="nueva" type="password" autoComplete="new-password" required minLength={8} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="repetir">Repetir contraseña</label>
          <input id="repetir" name="repetir" type="password" autoComplete="new-password" required minLength={8} className="input" />
        </div>
        <button className="btn w-full">Guardar contraseña</button>
      </form>
    </CajaCentral>
  );
}
