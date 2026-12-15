import Link from "next/link";
import { redirect } from "next/navigation";
import { login } from "@/app/actions/auth";
import { getUser, inicioDe } from "@/lib/auth";
import { empresa, q1 } from "@/lib/db";
import { CajaCentral, Flash, SP } from "@/components/ui";

export default async function Login({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const u = await getUser();
  if (u) redirect(inicioDe(u));
  if (!(await q1("SELECT 1 AS x FROM users WHERE role='admin' LIMIT 1"))) redirect("/setup");
  const emp = await empresa();
  return (
    <CajaCentral titulo="Ingresar" razon={emp.razon}>
      <Flash sp={sp} />
      <form action={login} className="space-y-4">
        <div>
          <label className="label" htmlFor="cuil">CUIL (sin guiones)</label>
          <input id="cuil" name="cuil" inputMode="numeric" autoComplete="username" required className="input" placeholder="20123456789" />
        </div>
        <div>
          <label className="label" htmlFor="clave">Contraseña</label>
          <input id="clave" name="clave" type="password" autoComplete="current-password" required className="input" />
        </div>
        <button className="btn w-full">Ingresar</button>
      </form>
      <p className="mt-4 text-sm"><Link className="link" href="/recuperar">Olvidé mi contraseña</Link></p>
    </CajaCentral>
  );
}
