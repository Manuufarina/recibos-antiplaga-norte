import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { q, q1, Row } from "@/lib/db";
import { Flash, SP } from "@/components/ui";
import { descartarLote, guardarLote, publicarLote } from "@/app/actions/documentos";
import { fmtCuil, fmtPeriodo, tipoLabel } from "@/lib/util";

export default async function Lote({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const sp = await searchParams;
  const actor = await requireStaff();
  const b = await q1<Row>("SELECT * FROM batches WHERE id=$1", [id]);
  if (!b) notFound();
  if (b.status !== "borrador") redirect(`/admin/documentos?periodo=${b.periodo}&tipo=${b.tipo}`);
  const docs = await q<Row>("SELECT id,pagina,user_id,cuil_detectado,status FROM documents WHERE batch_id=$1 ORDER BY pagina", [id]);
  const empleados = await q<Row>("SELECT id,apellido,nombre,cuil,active,email,(password_hash IS NOT NULL) AS activado FROM users WHERE role='empleado' ORDER BY apellido,nombre");
  const porId = new Map(empleados.map((e) => [e.id, e]));
  const mostrados = new Set<string>();
  const yaTienen = await q<Row>(
    "SELECT DISTINCT user_id FROM documents WHERE tipo=$1 AND periodo=$2 AND status IN ('pendiente','firmado','disconforme') AND (batch_id IS NULL OR batch_id<>$3)",
    [b.tipo, b.periodo, id],
  );
  const duplicados = new Set(yaTienen.map((r) => r.user_id));
  const asignados = new Set(docs.filter((d) => d.status === "borrador" && d.user_id).map((d) => d.user_id));
  const faltantes = empleados.filter((e) => e.active && !asignados.has(e.id));
  const repetidos = docs.filter((d) => d.user_id && docs.filter((x) => x.user_id === d.user_id && x.status === "borrador").length > 1).length > 0;

  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <div>
        <h1 className="h1">Revisar lote: {tipoLabel(b.tipo)} — {fmtPeriodo(b.periodo)}</h1>
        <p className="text-sm text-stone-600">{b.paginas} páginas. Verificá que cada recibo esté asignado al empleado correcto y publicá. Hasta que publiques, los empleados no ven nada.</p>
      </div>

      {faltantes.length > 0 && (
        <div className="card border-amber-300 bg-amber-50 text-sm">
          <strong>Empleados activos sin recibo en este lote:</strong> {faltantes.map((e) => `${e.apellido}, ${e.nombre}`).join(" · ")}
        </div>
      )}
      {repetidos && <div className="card border-amber-300 bg-amber-50 text-sm">Hay un empleado con más de un recibo asignado en este lote. Revisalo antes de publicar.</div>}

      <form className="card overflow-x-auto p-0">
        <input type="hidden" name="batch" value={id} />
        <table className="tabla">
          <thead><tr><th>Página</th><th>CUIL leído en el recibo</th><th>Asignar a</th><th>Vista previa</th></tr></thead>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id} className={d.status === "descartado" ? "opacity-60" : !d.user_id ? "bg-amber-50" : ""}>
                <td className="font-medium">{d.pagina}</td>
                <td>{d.cuil_detectado ? fmtCuil(d.cuil_detectado) : <span className="text-stone-500">No se encontró</span>}</td>
                <td>
                  <select name={`asig_${d.id}`} defaultValue={d.status === "descartado" ? "descartar" : d.user_id ?? ""} className="input max-w-xs" aria-label={`Empleado para la página ${d.pagina}`}>
                    <option value="">— Sin asignar —</option>
                    {empleados.map((e) => <option key={e.id} value={e.id}>{e.apellido}, {e.nombre} ({fmtCuil(e.cuil)}){e.active ? "" : " — inactivo"}</option>)}
                    <option value="descartar">Descartar esta página</option>
                  </select>
                  {(() => {
                    const e = d.user_id ? porId.get(d.user_id) : null;
                    if (!e || e.email || e.activado || mostrados.has(e.id)) return null;
                    mostrados.add(e.id);
                    return (
                      <div className="mt-2 rounded-md border border-amber-300 bg-amber-50 p-2">
                        <div className="mb-1 text-xs font-medium text-amber-900">Empleado nuevo creado desde el recibo. Revisá el nombre y cargá su correo:</div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <input name={`emp_${e.id}_apellido`} defaultValue={e.apellido} className="input" aria-label="Apellido" placeholder="Apellido" />
                          <input name={`emp_${e.id}_nombre`} defaultValue={e.nombre} className="input" aria-label="Nombre" placeholder="Nombre" />
                          <input name={`emp_${e.id}_email`} type="email" className="input" aria-label="Correo electrónico" placeholder="Correo electrónico" />
                        </div>
                      </div>
                    );
                  })()}
                  {d.user_id && duplicados.has(d.user_id) && <div className="mt-1 text-xs text-orange-700">Este empleado ya tiene un documento de este tipo y período.</div>}
                </td>
                <td><a className="link" href={`/api/doc/${d.id}?v=original`} target="_blank" rel="noreferrer">Ver página</a></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex flex-wrap items-center gap-3 border-t border-stone-200 p-4">
          <button formAction={publicarLote} className="btn">Publicar y avisar a los empleados</button>
          <button formAction={guardarLote} className="btn-sec">Guardar sin publicar</button>
          <Link href="/admin/cargar" className="link text-sm">Volver</Link>
          {actor.role === "admin" && <button formAction={descartarLote} className="btn-danger ml-auto">Descartar lote</button>}
        </div>
      </form>
    </div>
  );
}
