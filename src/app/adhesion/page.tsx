import { redirect } from "next/navigation";
import { aceptarAdhesion } from "@/app/actions/auth";
import { requireUser } from "@/lib/auth";
import { empresa } from "@/lib/db";
import { CajaCentral, Flash, SP } from "@/components/ui";
import { fmtCuil } from "@/lib/util";

export default async function Adhesion({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const u = await requireUser({ permitirPendientes: true });
  if (u.must_change) redirect("/cambiar-clave");
  if (u.role !== "empleado" || u.adhesion_at) redirect("/");
  const emp = await empresa();
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <div className="card">
        <h1 className="h1 mb-4">Adhesión al sistema de recibos y documentación digital</h1>
        <Flash sp={sp} />
        <div className="space-y-3 text-sm leading-relaxed text-stone-700">
          <p>Yo, <strong>{u.nombre} {u.apellido}</strong>, CUIL <strong>{fmtCuil(u.cuil)}</strong>, tomo conocimiento y acepto que:</p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>{emp.razon} pondrá a mi disposición en este portal mis recibos de haberes y demás documentación laboral en formato digital.</li>
            <li>Firmaré esos documentos mediante firma electrónica: ingreso con mi CUIL y contraseña personal, trazo de mi firma en pantalla y un código de un solo uso que recibiré en mi correo <strong>{u.email}</strong>.</li>
            <li>Mi contraseña y los códigos son personales e intransferibles, y soy responsable de su resguardo.</li>
            <li>Puedo firmar un recibo en disconformidad y dejar asentado el motivo.</li>
            <li>Puedo ver, descargar y guardar copia de mis documentos firmados en todo momento.</li>
            <li>Recibiré en ese correo los avisos de nuevos documentos; si cambia, debo informarlo a la empresa.</li>
          </ol>
          <p className="text-stone-500">Queda registrada la fecha, la hora y la dirección IP de esta aceptación.</p>
        </div>
        <form action={aceptarAdhesion} className="mt-5 space-y-4">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="acepto" required className="mt-1 h-4 w-4" />
            <span>Leí y acepto las condiciones de uso del sistema de firma electrónica.</span>
          </label>
          <button className="btn">Aceptar y continuar</button>
        </form>
      </div>
    </main>
  );
}
