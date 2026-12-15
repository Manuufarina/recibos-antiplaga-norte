import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { q, Row } from "@/lib/db";
import { Estado, Flash, SP } from "@/components/ui";
import { subirLote } from "@/app/actions/documentos";
import FormConArchivo from "@/components/FormConArchivo";
import { TIPOS, fmtFecha, fmtPeriodo, periodoActual, tipoLabel } from "@/lib/util";

export const maxDuration = 60;

export default async function Cargar({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await requireStaff();
  const lotes = await q<Row>(
    `SELECT b.id,b.tipo,b.periodo,b.paginas,b.status,b.created_at,u.apellido,u.nombre FROM batches b LEFT JOIN users u ON u.id=b.created_by ORDER BY b.created_at DESC LIMIT 24`,
  );
  const estadoLote: Record<string, string> = { borrador: "borrador", publicado: "firmado", descartado: "descartado" };
  return (
    <div className="space-y-6">
      <Flash sp={sp} />
      <section className="card max-w-xl">
        <h1 className="h1 mb-1">Cargar recibos (PDF masivo)</h1>
        <p className="mb-4 text-sm text-stone-600">Subí el PDF que genera tu sistema de liquidación, con una página por empleado. El sistema lo separa y asigna cada página según el CUIL que figura en el recibo. Antes de publicar vas a poder revisar la asignación.</p>
        <FormConArchivo action={subirLote} boton="Procesar PDF">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="tipo">Tipo</label>
              <select id="tipo" name="tipo" className="input">
                {Object.entries(TIPOS).filter(([, t]) => t.masivo).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="periodo">Período</label>
              <input id="periodo" name="periodo" type="month" required defaultValue={periodoActual()} className="input" />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="archivo">Archivo PDF (hasta 50 MB)</label>
            <input id="archivo" name="archivo" type="file" accept="application/pdf" required className="input" />
          </div>
        </FormConArchivo>
      </section>

      <section className="card overflow-x-auto p-0">
        <h2 className="px-5 pt-4 text-lg font-semibold">Lotes cargados</h2>
        {lotes.length === 0 ? <p className="p-5 text-sm text-stone-500">Todavía no se cargó ningún lote.</p> : (
          <table className="tabla mt-3">
            <thead><tr><th>Período</th><th>Tipo</th><th>Páginas</th><th>Estado</th><th>Cargado</th><th>Por</th><th></th></tr></thead>
            <tbody>
              {lotes.map((b) => (
                <tr key={b.id}>
                  <td className="font-medium">{fmtPeriodo(b.periodo)}</td>
                  <td>{tipoLabel(b.tipo)}</td>
                  <td>{b.paginas}</td>
                  <td>{b.status === "publicado" ? <span className="badge bg-green-100 text-green-800">Publicado</span> : <Estado s={estadoLote[b.status] ?? b.status} />}</td>
                  <td>{fmtFecha(b.created_at)}</td>
                  <td>{b.apellido ? `${b.apellido}, ${b.nombre}` : "—"}</td>
                  <td className="space-x-3 whitespace-nowrap">
                    {b.status === "borrador" && <Link className="link" href={`/admin/lotes/${b.id}`}>Revisar y publicar</Link>}
                    {b.status === "publicado" && <Link className="link" href={`/admin/documentos?periodo=${b.periodo}&tipo=${b.tipo}`}>Seguimiento</Link>}
                    <a className="link" href={`/api/lote/${b.id}`}>PDF original</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
