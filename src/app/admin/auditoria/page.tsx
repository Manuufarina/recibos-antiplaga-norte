import { requireStaff } from "@/lib/auth";
import { q, q1, Row } from "@/lib/db";
import { ACCIONES } from "@/lib/audit";
import { fmtFecha } from "@/lib/util";
import { SP } from "@/components/ui";

const PAYLOAD = `at || '|' || coalesce(user_id,'') || '|' || coalesce(actor,'') || '|' || action || '|' || coalesce(entity,'') || '|' || coalesce(entity_id,'') || '|' || coalesce(ip,'') || '|' || coalesce(detail,'')`;

export default async function Auditoria({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await requireStaff();
  const accion = typeof sp.accion === "string" ? sp.accion : "";
  const texto = typeof sp.q === "string" ? sp.q.trim() : "";
  const cond: string[] = [];
  const p: unknown[] = [];
  if (accion) cond.push(`action=$${p.push(accion)}`);
  if (texto) cond.push(`(actor ILIKE $${p.push(`%${texto}%`)} OR detail ILIKE $${p.length} OR entity_id=$${p.push(texto)})`);
  const rows = await q<Row>(`SELECT seq,at,actor,action,entity,entity_id,ip,detail FROM audit ${cond.length ? "WHERE " + cond.join(" AND ") : ""} ORDER BY seq DESC LIMIT 300`, p);
  const integridad = (await q1<Row>(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE hash <> encode(sha256(convert_to(prev_hash || '|' || ${PAYLOAD}, 'UTF8')), 'hex'))::int AS alterados,
            count(*) FILTER (WHERE prev_hash <> coalesce(ant, ''))::int AS cortes
     FROM (SELECT *, lag(hash) OVER (ORDER BY seq) AS ant FROM audit) a`,
  ))!;
  const ok = integridad.alterados === 0 && integridad.cortes === 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">Registro de auditoría</h1>
        <a className="btn-sec" href="/api/export/auditoria">Exportar todo (CSV)</a>
      </div>
      <div className={`card text-sm ${ok ? "border-green-200 bg-green-50 text-green-900" : "border-red-300 bg-red-50 text-red-800"}`}>
        {ok
          ? `Integridad verificada: los ${integridad.total} asientos están encadenados y sin alteraciones.`
          : `Atención: se detectaron ${integridad.alterados} asientos alterados y ${integridad.cortes} cortes en la cadena.`}
        <span className="block text-xs opacity-80">Los asientos no se pueden editar ni borrar desde el sistema. Cada uno guarda la huella del anterior.</span>
      </div>
      <form className="card flex flex-wrap items-end gap-3" method="get">
        <div>
          <label className="label" htmlFor="accion">Acción</label>
          <select id="accion" name="accion" defaultValue={accion} className="input"><option value="">Todas</option>{Object.entries(ACCIONES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </div>
        <div><label className="label" htmlFor="q">Buscar (persona, detalle o identificador)</label><input id="q" name="q" defaultValue={texto} className="input w-72" /></div>
        <button className="btn">Filtrar</button>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="tabla">
          <thead><tr><th>N.º</th><th>Fecha y hora</th><th>Quién</th><th>Acción</th><th>Detalle</th><th>IP</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.seq}>
                <td>{r.seq}</td>
                <td className="whitespace-nowrap">{fmtFecha(r.at)}</td>
                <td>{r.actor}</td>
                <td>{ACCIONES[r.action] ?? r.action}</td>
                <td className="max-w-md break-words text-xs text-stone-700">{r.detail}{r.entity_id && <span className="block text-stone-400">{r.entity} {r.entity_id}</span>}</td>
                <td className="text-xs">{r.ip}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 300 && <p className="p-3 text-xs text-stone-500">Se muestran los últimos 300 asientos. Usá los filtros o exportá el registro completo.</p>}
      </div>
    </div>
  );
}
