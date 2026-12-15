import { requireAdmin } from "@/lib/auth";
import { empresa, getSetting, q, Row } from "@/lib/db";
import { Flash, SP } from "@/components/ui";
import { guardarConfig, probarCorreo } from "@/app/actions/documentos";
import { modoDemo, remitente } from "@/lib/mail";
import { fmtFecha } from "@/lib/util";

export default async function Configuracion({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await requireAdmin();
  const emp = await empresa();
  const dias = await getSetting("recordatorio_dias", "3");
  const demo = modoDemo();
  const correos = await q<Row>("SELECT at,to_addr,subject,body,status,error FROM emails ORDER BY at DESC LIMIT 25");
  return (
    <div className="space-y-6">
      <Flash sp={sp} />
      <h1 className="h1">Configuración</h1>
      <section className="card max-w-2xl">
        <h2 className="mb-3 text-lg font-semibold">Empresa y recordatorios</h2>
        <form action={guardarConfig} className="space-y-3">
          <div><label className="label" htmlFor="razon_social">Razón social</label><input id="razon_social" name="razon_social" defaultValue={emp.razon} required className="input" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="cuit">CUIT</label><input id="cuit" name="cuit" defaultValue={emp.cuit} inputMode="numeric" className="input" placeholder="30-12345678-9" /></div>
            <div><label className="label" htmlFor="recordatorio_dias">Recordar cada (días)</label><input id="recordatorio_dias" name="recordatorio_dias" type="number" min={0} max={30} defaultValue={dias} className="input" /></div>
          </div>
          <div><label className="label" htmlFor="domicilio">Domicilio</label><input id="domicilio" name="domicilio" defaultValue={emp.domicilio} className="input" /></div>
          <p className="text-xs text-stone-500">El CUIT de la empresa se usa para no confundirlo con el CUIL del empleado al leer los recibos. Con 0 días se desactivan los recordatorios automáticos.</p>
          <button className="btn">Guardar</button>
        </form>
      </section>

      <section className="card max-w-2xl text-sm">
        <h2 className="mb-2 text-lg font-semibold">Firma del empleador</h2>
        <p><span className="badge bg-stone-200 text-stone-700">No configurada</span></p>
        <p className="mt-2 text-stone-600">Los documentos se publican sin firma digital del empleador. Cuando tengas el certificado se incorpora este paso sin afectar lo ya firmado.</p>
      </section>

      <section className="card max-w-2xl text-sm">
        <h2 className="mb-2 text-lg font-semibold">Correo saliente</h2>
        <p>Remitente: <strong>{remitente()}</strong></p>
        <p>Estado: {demo ? <span className="badge bg-amber-100 text-amber-800">Sin configurar (modo demostración)</span> : <span className="badge bg-green-100 text-green-800">Configurado</span>}</p>
        <form action={probarCorreo} className="mt-3"><button className="btn-sec">Enviar correo de prueba a mi dirección</button></form>
      </section>

      <section className="card overflow-x-auto p-0">
        <h2 className="px-5 pt-4 text-lg font-semibold">Últimos correos</h2>
        <table className="tabla mt-3">
          <thead><tr><th>Fecha</th><th>Para</th><th>Asunto</th><th>Estado</th>{demo && <th>Contenido (solo en demostración)</th>}</tr></thead>
          <tbody>
            {correos.map((c, i) => (
              <tr key={i}>
                <td className="whitespace-nowrap">{fmtFecha(c.at)}</td>
                <td>{c.to_addr}</td>
                <td>{c.subject}</td>
                <td>{c.status === "enviado" ? "Enviado" : c.status === "demo" ? "No enviado (demo)" : `Error: ${c.error ?? ""}`}</td>
                {demo && <td className="max-w-md whitespace-pre-wrap break-words text-xs text-stone-600">{c.body}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
