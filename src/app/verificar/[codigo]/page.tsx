import { q1, Row } from "@/lib/db";
import { CajaCentral } from "@/components/ui";
import { fmtFecha, fmtPeriodo, tipoLabel } from "@/lib/util";

const LEYENDA: Record<string, string> = { conforme: "Recibí conforme", disconforme: "Firmado en disconformidad", notificado: "Notificado" };

export default async function Verificar({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const s = await q1<Row>(
    `SELECT s.signed_at,s.conformidad,s.original_sha256,s.signed_sha256,d.tipo,d.periodo,d.status,u.nombre,u.apellido,u.cuil
     FROM signatures s JOIN documents d ON d.id=s.document_id JOIN users u ON u.id=s.user_id WHERE s.codigo=$1`,
    [codigo.toUpperCase().slice(0, 20)],
  );
  if (!s) {
    return (
      <CajaCentral titulo="Verificación de firma">
        <p className="text-sm text-red-700">No existe ninguna firma registrada con ese código.</p>
      </CajaCentral>
    );
  }
  // Se muestran solo datos parciales: quien tiene el documento puede cotejarlos sin exponer información personal.
  const iniciales = `${s.nombre[0]}. ${s.apellido[0]}.`;
  const cuil = `${s.cuil.slice(0, 2)}-*****${s.cuil.slice(7, 10)}-${s.cuil.slice(10)}`;
  return (
    <CajaCentral titulo="Verificación de firma">
      <p className="mb-3 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900">La firma existe en el registro.</p>
      <dl className="space-y-2 text-sm">
        <div><dt className="text-stone-500">Documento</dt><dd>{tipoLabel(s.tipo)}{s.periodo ? ` — ${fmtPeriodo(s.periodo)}` : ""}</dd></div>
        <div><dt className="text-stone-500">Firmante</dt><dd>{iniciales} · CUIL {cuil}</dd></div>
        <div><dt className="text-stone-500">Fecha y hora</dt><dd>{fmtFecha(s.signed_at)}</dd></div>
        <div><dt className="text-stone-500">Carácter</dt><dd>{LEYENDA[s.conformidad] ?? s.conformidad}</dd></div>
        <div><dt className="text-stone-500">SHA-256 del original</dt><dd className="break-all font-mono text-xs">{s.original_sha256}</dd></div>
        <div><dt className="text-stone-500">SHA-256 del documento firmado</dt><dd className="break-all font-mono text-xs">{s.signed_sha256}</dd></div>
      </dl>
    </CajaCentral>
  );
}
