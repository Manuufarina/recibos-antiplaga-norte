import Link from "next/link";
import { requireEmpleado } from "@/lib/auth";
import { empresa, q, Row } from "@/lib/db";
import { Encabezado, Estado, Flash, SP } from "@/components/ui";
import { TIPOS, fmtFecha, fmtPeriodo, tipoLabel } from "@/lib/util";

export default async function MisDocumentos({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const u = await requireEmpleado();
  const emp = await empresa();
  const tipo = typeof sp.tipo === "string" ? sp.tipo : "";
  const docs = await q<Row>(
    `SELECT id,tipo,categoria,titulo,periodo,status,published_at,signed_at FROM documents
     WHERE user_id=$1 AND status IN ('pendiente','firmado','disconforme','informativo')
     ORDER BY published_at DESC`,
    [u.id],
  );
  const pendientes = docs.filter((d) => d.status === "pendiente");
  const resto = docs.filter((d) => d.status !== "pendiente" && (!tipo || d.tipo === tipo));
  const tiposPresentes = [...new Set(docs.map((d) => d.tipo as string))];

  return (
    <>
      <Encabezado user={u} razon={emp.razon} />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Flash sp={sp} />
        <h1 className="h1 mb-1">Hola, {u.nombre}</h1>
        <p className="mb-5 text-sm text-stone-600">
          {pendientes.length ? `Tenés ${pendientes.length} documento${pendientes.length > 1 ? "s" : ""} pendiente${pendientes.length > 1 ? "s" : ""} de firma.` : "No tenés documentos pendientes de firma."}
        </p>

        {pendientes.length > 0 && (
          <section className="mb-8 space-y-3">
            {pendientes.map((d) => (
              <Link key={d.id} href={`/documento/${d.id}`} className="card flex items-center justify-between gap-3 border-amber-300 bg-amber-50 hover:bg-amber-100">
                <div>
                  <div className="font-medium">{tipoLabel(d.tipo)}{d.titulo !== tipoLabel(d.tipo) ? ` — ${d.titulo}` : ""}</div>
                  <div className="text-sm text-stone-600">{d.periodo ? `${fmtPeriodo(d.periodo)} · ` : ""}Publicado el {fmtFecha(d.published_at, false)}</div>
                </div>
                <span className="btn shrink-0">Ver y firmar</span>
              </Link>
            ))}
          </section>
        )}

        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Mis documentos</h2>
            <div className="flex flex-wrap gap-2 text-sm">
              <Link href="/mis-documentos" className={`badge ${!tipo ? "bg-brand text-white" : "bg-stone-200 text-stone-700"}`}>Todos</Link>
              {tiposPresentes.map((t) => (
                <Link key={t} href={`/mis-documentos?tipo=${t}`} className={`badge ${tipo === t ? "bg-brand text-white" : "bg-stone-200 text-stone-700"}`}>{TIPOS[t as keyof typeof TIPOS]?.label ?? t}</Link>
              ))}
            </div>
          </div>
          {resto.length === 0 ? (
            <p className="card text-sm text-stone-500">Todavía no hay documentos en tu historial.</p>
          ) : (
            <ul className="card divide-y divide-stone-100 p-0">
              {resto.map((d) => (
                <li key={d.id}>
                  <Link href={`/documento/${d.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-stone-50">
                    <div>
                      <div className="text-sm font-medium">{tipoLabel(d.tipo)}{d.titulo !== tipoLabel(d.tipo) ? ` — ${d.titulo}` : ""}{d.categoria ? ` (${d.categoria})` : ""}</div>
                      <div className="text-xs text-stone-500">{d.periodo ? `${fmtPeriodo(d.periodo)} · ` : ""}{d.signed_at ? `Firmado el ${fmtFecha(d.signed_at)}` : `Publicado el ${fmtFecha(d.published_at, false)}`}</div>
                    </div>
                    <Estado s={d.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
