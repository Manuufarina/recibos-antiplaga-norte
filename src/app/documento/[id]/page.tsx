import Link from "next/link";
import { notFound } from "next/navigation";
import { reqCtx, requireEmpleado } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { empresa, q, q1, Row } from "@/lib/db";
import { Encabezado, Estado, Flash, SP } from "@/components/ui";
import PdfVisor from "@/components/PdfVisor";
import Firmar from "@/components/Firmar";
import { TIPOS, TipoDoc, fmtFecha, fmtPeriodo, tipoLabel } from "@/lib/util";

export default async function Documento({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const sp = await searchParams;
  const u = await requireEmpleado();
  const d = await q1<Row>(
    `SELECT d.*, s.codigo, s.conformidad, s.observacion FROM documents d LEFT JOIN signatures s ON s.document_id=d.id
     WHERE d.id=$1 AND d.user_id=$2 AND d.status IN ('pendiente','firmado','disconforme','informativo')`,
    [id, u.id],
  );
  if (!d) notFound();
  if (!d.viewed_at) {
    await q("UPDATE documents SET viewed_at=now() WHERE id=$1 AND viewed_at IS NULL", [id]);
    await audit({ ...(await reqCtx()), user: u }, "documento_visto", "documento", id);
  }
  const emp = await empresa();
  const firmado = !!d.signed_file_id;
  const titulo = `${tipoLabel(d.tipo)}${d.titulo !== tipoLabel(d.tipo) ? ` — ${d.titulo}` : ""}`;

  return (
    <>
      <Encabezado user={u} razon={emp.razon} />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <p className="mb-3 text-sm"><Link className="link" href="/mis-documentos">← Mis documentos</Link></p>
        <Flash sp={sp} />
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="h1">{titulo}</h1>
            <p className="text-sm text-stone-600">{d.periodo ? `${fmtPeriodo(d.periodo)} · ` : ""}Publicado el {fmtFecha(d.published_at, false)}</p>
          </div>
          <Estado s={d.status} />
        </div>

        {firmado && (
          <div className="card mb-4 text-sm">
            <p>Firmado el <strong>{fmtFecha(d.signed_at)}</strong>. Código de verificación: <strong>{d.codigo}</strong></p>
            {d.observacion && <p className="mt-1 text-stone-600">Observación: {d.observacion}</p>}
          </div>
        )}

        <div className="mb-4 flex flex-wrap gap-2">
          {firmado && <a className="btn" href={`/api/doc/${id}?v=firmado&dl=1`}>Descargar copia firmada</a>}
          <a className="btn-sec" href={`/api/doc/${id}?v=original&dl=1`}>Descargar original</a>
        </div>

        <div className="mb-6">
          <PdfVisor url={`/api/doc/${id}?v=${firmado ? "firmado" : "original"}`} />
        </div>

        {d.status === "pendiente" && <Firmar docId={id} admiteDisconformidad={TIPOS[d.tipo as TipoDoc]?.disconformidad ?? false} />}
      </main>
    </>
  );
}
