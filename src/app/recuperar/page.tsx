import Link from "next/link";
import { solicitarReset } from "@/app/actions/auth";
import { CajaCentral, Flash, SP } from "@/components/ui";

export default async function Recuperar({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  return (
    <CajaCentral titulo="Recuperar contraseña">
      <Flash sp={sp} />
      <p className="mb-4 text-sm text-stone-600">Ingresá tu CUIL y te enviamos un enlace al correo que tenés registrado.</p>
      <form action={solicitarReset} className="space-y-4">
        <div>
          <label className="label" htmlFor="cuil">CUIL (sin guiones)</label>
          <input id="cuil" name="cuil" inputMode="numeric" required className="input" />
        </div>
        <button className="btn w-full">Enviar enlace</button>
      </form>
      <p className="mt-4 text-sm"><Link className="link" href="/login">Volver al ingreso</Link></p>
    </CajaCentral>
  );
}
