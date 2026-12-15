import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { q, q1, Row } from "@/lib/db";
import { Flash, SP } from "@/components/ui";
import { recordar, recordarTodos } from "@/app/actions/documentos";
import { fmtCuil, fmtFecha, fmtPeriodo, tipoLabel } from "@/lib/util";

export default async function Inicio({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await requireStaff();
  const c = (await q1<Row>(
    `SELECT (SELECT count(*)::int FROM documents WHERE status='pendiente') AS pendientes,
            (SELECT count(*)::int FROM documents WHERE status='disconforme') AS disconformes,
            (SELECT count(*)::int FROM documents WHERE status='firmado') AS firmados,
            (SELECT count(*)::int FROM users WHERE role='empleado' AND active) AS empleados,
            (SELECT count(*)::int FROM users WHERE role='empleado' AND active AND password_hash IS NULL) AS sin_activar,
            (SELECT count(*)::int FROM users WHERE role='empleado' AND active AND password_hash IS NOT NULL AND adhesion_at IS NULL) AS sin_adhesion`,
  ))!;
  const periodos = await q<Row>(
    `SELECT periodo,tipo,count(*)::int AS total,
            count(*) FILTER (WHERE status='firmado')::int AS firmados,
            count(*) FILTER (WHERE status='disconforme')::int AS disconformes,
            count(*) FILTER (WHERE status='pendiente')::int AS pendientes
     FROM documents WHERE periodo IS NOT NULL AND status IN ('pendiente','firmado','disconforme')
     GROUP BY periodo,tipo ORDER BY periodo DESC, tipo LIMIT 12`,
  );
  const viejos = await q<Row>(
    `SELECT d.id,d.tipo,d.titulo,d.periodo,d.published_at,d.viewed_at,d.last_reminder_at,u.apellido,u.nombre,u.cuil
     FROM documents d JOIN users u ON u.id=d.user_id WHERE d.status='pendiente' ORDER BY d.published_at ASC LIMIT 15`,
  );
  const disc = await q<Row>(
    `SELECT d.id,d.tipo,d.periodo,d.signed_at,s.observacion,u.apellido,u.nombre FROM documents d JOIN signatures s ON s.document_id=d.id JOIN users u ON u.id=d.user_id
     WHERE d.status='disconforme' ORDER BY d.signed_at DESC LIMIT 5`,
  );
  const borradores = await q<Row>("SELECT id,tipo,periodo,created_at FROM batches WHERE status='borrador' ORDER BY created_at DESC");

  const tarjetas: [string, number, string, string][] = [
    ["Pendientes de firma", c.pendientes, "/admin/documentos?estado=pendiente", "text-amber-700"],
    ["Firmados", c.firmados, "/admin/documentos?estado=firmado", "text-green-700"],
    ["En disconformidad", c.disconformes, "/admin/documentos?estado=disconforme", "text-orange-700"],
    ["Empleados activos", c.empleados, "/admin/empleados", "text-stone-800"],
  ];

  return (
    <div className="space-y-6">
      <Flash sp={sp} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tarjetas.map(([label, n, href, cls]) => (
          <Link key={label} href={href} className="card hover:border-brand">
            <div className={`text-3xl font-semibold ${cls}`}>{n}</div>
            <div className="text-sm text-stone-600">{label}</div>
          </Link>
        ))}
      </div>

      {(c.sin_activar > 0 || c.sin_adhesion > 0 || borradores.length > 0) && (
        <div className="card space-y-1 border-amber-300 bg-amber-50 text-sm">
          {borradores.map((b) => (
            <p key={b.id}>Hay un lote sin publicar: <Link className="link" href={`/admin/lotes/${b.id}`}>{tipoLabel(b.tipo)} {fmtPeriodo(b.periodo)}</Link> (cargado el {fmtFecha(b.created_at)}).</p>
          ))}
          {c.sin_activar > 0 && <p>{c.sin_activar} empleado(s) todavía no activaron su cuenta. <Link className="link" href="/admin/empleados">Ver empleados</Link></p>}
          {c.sin_adhesion > 0 && <p>{c.sin_adhesion} empleado(s) activaron su cuenta pero no aceptaron la adhesión al sistema.</p>}
        </div>
      )}

      <section className="card overflow-x-auto p-0">
        <h2 className="px-5 pt-4 text-lg font-semibold">Avance por período</h2>
        {periodos.length === 0 ? (
          <p className="p-5 text-sm text-stone-500">Todavía no se publicaron recibos. Empezá por <Link className="link" href="/admin/cargar">cargar un PDF</Link>.</p>
        ) : (
          <table className="tabla mt-3">
            <thead><tr><th>Período</th><th>Tipo</th><th>Firmados</th><th>Disconformes</th><th>Pendientes</th><th>Avance</th><th></th></tr></thead>
            <tbody>
              {periodos.map((p) => {
                const pct = Math.round(((p.firmados + p.disconformes) / p.total) * 100);
                return (
                  <tr key={p.periodo + p.tipo}>
                    <td className="font-medium">{fmtPeriodo(p.periodo)}</td>
                    <td>{tipoLabel(p.tipo)}</td>
                    <td>{p.firmados}</td>
                    <td>{p.disconformes}</td>
                    <td>{p.pendientes}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-28 overflow-hidden rounded bg-stone-200"><div className="h-2 bg-brand" style={{ width: `${pct}%` }} /></div>
                        <span className="text-xs text-stone-600">{pct}%</span>
                      </div>
                    </td>
                    <td><Link className="link" href={`/admin/documentos?periodo=${p.periodo}&tipo=${p.tipo}`}>Ver</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="card overflow-x-auto p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
          <h2 className="text-lg font-semibold">Quiénes faltan firmar</h2>
          {viejos.length > 0 && (
            <form action={recordarTodos}><input type="hidden" name="volver" value="/admin" /><button className="btn-sec">Recordar a todos los pendientes</button></form>
          )}
        </div>
        {viejos.length === 0 ? (
          <p className="p-5 text-sm text-stone-500">No hay documentos pendientes de firma.</p>
        ) : (
          <table className="tabla mt-3">
            <thead><tr><th>Empleado</th><th>Documento</th><th>Publicado</th><th>¿Lo abrió?</th><th>Último recordatorio</th><th></th></tr></thead>
            <tbody>
              {viejos.map((d) => (
                <tr key={d.id}>
                  <td><div className="font-medium">{d.apellido}, {d.nombre}</div><div className="text-xs text-stone-500">{fmtCuil(d.cuil)}</div></td>
                  <td>{tipoLabel(d.tipo)}{d.periodo ? ` — ${fmtPeriodo(d.periodo)}` : ` — ${d.titulo}`}</td>
                  <td>{fmtFecha(d.published_at, false)}</td>
                  <td>{d.viewed_at ? fmtFecha(d.viewed_at) : "No"}</td>
                  <td>{fmtFecha(d.last_reminder_at)}</td>
                  <td><form action={recordar}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="volver" value="/admin" /><button className="link">Recordar</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {disc.length > 0 && (
        <section className="card">
          <h2 className="mb-3 text-lg font-semibold">Últimas firmas en disconformidad</h2>
          <ul className="space-y-3 text-sm">
            {disc.map((d) => (
              <li key={d.id} className="border-l-4 border-orange-300 pl-3">
                <div className="font-medium">{d.apellido}, {d.nombre} — {tipoLabel(d.tipo)} {fmtPeriodo(d.periodo)} <span className="font-normal text-stone-500">({fmtFecha(d.signed_at)})</span></div>
                <div className="text-stone-700">{d.observacion}</div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
