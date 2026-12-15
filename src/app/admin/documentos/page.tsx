import { requireStaff } from "@/lib/auth";
import { q, Row } from "@/lib/db";
import { Estado, Flash, SP } from "@/components/ui";
import { anularDocumento, recordar, recordarTodos } from "@/app/actions/documentos";
import { filtrosDe, listarDocumentos } from "@/lib/docs";
import { ESTADOS, TIPOS, fmtCuil, fmtFecha, fmtPeriodo, tipoLabel } from "@/lib/util";

export default async function Documentos({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const actor = await requireStaff();
  const f = filtrosDe(sp);
  const docs = await listarDocumentos(f);
  const empleados = await q<Row>("SELECT id,apellido,nombre FROM users WHERE role='empleado' ORDER BY apellido,nombre");
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  const volver = `/admin/documentos${qs ? `?${qs}` : ""}`;
  const cuenta = (s: string) => docs.filter((d) => d.status === s).length;

  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <h1 className="h1">Seguimiento de documentos</h1>

      <form className="card grid grid-cols-2 items-end gap-3 md:grid-cols-5" method="get">
        <div><label className="label" htmlFor="periodo">Período</label><input id="periodo" type="month" name="periodo" defaultValue={f.periodo ?? ""} className="input" /></div>
        <div>
          <label className="label" htmlFor="tipo">Tipo</label>
          <select id="tipo" name="tipo" defaultValue={f.tipo ?? ""} className="input"><option value="">Todos</option>{Object.entries(TIPOS).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select>
        </div>
        <div>
          <label className="label" htmlFor="estado">Estado</label>
          <select id="estado" name="estado" defaultValue={f.estado ?? ""} className="input"><option value="">Todos</option>{["pendiente", "firmado", "disconforme", "informativo", "anulado"].map((k) => <option key={k} value={k}>{ESTADOS[k].label}</option>)}</select>
        </div>
        <div>
          <label className="label" htmlFor="empleado">Empleado</label>
          <select id="empleado" name="empleado" defaultValue={f.empleado ?? ""} className="input"><option value="">Todos</option>{empleados.map((e) => <option key={e.id} value={e.id}>{e.apellido}, {e.nombre}</option>)}</select>
        </div>
        <button className="btn">Filtrar</button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-600">{docs.length} documentos · {cuenta("firmado")} firmados · {cuenta("disconforme")} en disconformidad · {cuenta("pendiente")} pendientes</p>
        <div className="flex flex-wrap gap-2">
          <a className="btn-sec" href={`/api/export/excel?${qs}`}>Exportar a Excel</a>
          <a className="btn-sec" href={`/api/export/zip?${qs}`}>Descargar PDF (ZIP)</a>
          <form action={recordarTodos}><input type="hidden" name="volver" value={volver} /><button className="btn-sec">Recordar a todos los pendientes</button></form>
        </div>
      </div>

      <div className="card overflow-x-auto p-0">
        {docs.length === 0 ? <p className="p-5 text-sm text-stone-500">No hay documentos con esos filtros.</p> : (
          <table className="tabla">
            <thead><tr><th>Empleado</th><th>Documento</th><th>Estado</th><th>Publicado</th><th>Abierto</th><th>Firmado</th><th>Archivos</th><th>Acciones</th></tr></thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id}>
                  <td><div className="font-medium">{d.apellido}, {d.nombre}</div><div className="text-xs text-stone-500">{fmtCuil(d.cuil)}</div></td>
                  <td>
                    <div>{tipoLabel(d.tipo)}{d.titulo !== tipoLabel(d.tipo) ? ` — ${d.titulo}` : ""}</div>
                    <div className="text-xs text-stone-500">{d.periodo ? fmtPeriodo(d.periodo) : d.categoria ?? ""}</div>
                    {d.observacion && <div className="mt-1 max-w-xs text-xs text-orange-800">Observación: {d.observacion}</div>}
                    {d.anulado_motivo && <div className="mt-1 max-w-xs text-xs text-red-700">Motivo: {d.anulado_motivo}</div>}
                  </td>
                  <td><Estado s={d.status} /></td>
                  <td className="whitespace-nowrap">{fmtFecha(d.published_at, false)}</td>
                  <td className="whitespace-nowrap">{d.viewed_at ? fmtFecha(d.viewed_at) : "No"}</td>
                  <td className="whitespace-nowrap">{d.signed_at ? fmtFecha(d.signed_at) : "—"}{d.codigo && <div className="text-xs text-stone-500">{d.codigo}</div>}</td>
                  <td className="space-x-2 whitespace-nowrap">
                    <a className="link" href={`/api/doc/${d.id}?v=original`} target="_blank" rel="noreferrer">Original</a>
                    {d.signed_file_id && <a className="link" href={`/api/doc/${d.id}?v=firmado`} target="_blank" rel="noreferrer">Firmado</a>}
                  </td>
                  <td>
                    {d.status === "pendiente" && (
                      <form action={recordar}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="volver" value={volver} /><button className="link">Recordar</button></form>
                    )}
                    {actor.role === "admin" && (d.status === "pendiente" || d.status === "informativo") && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-sm text-red-700">Anular</summary>
                        <form action={anularDocumento} className="mt-2 flex gap-2">
                          <input type="hidden" name="id" value={d.id} /><input type="hidden" name="volver" value={volver} />
                          <input name="motivo" required minLength={5} placeholder="Motivo" className="input w-40" aria-label="Motivo de anulación" />
                          <button className="btn-danger">Confirmar</button>
                        </form>
                      </details>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
