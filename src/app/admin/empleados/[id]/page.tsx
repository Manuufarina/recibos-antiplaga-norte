import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { q1, Row } from "@/lib/db";
import { Estado, Flash, SP } from "@/components/ui";
import { cambiarEstadoUsuario, editarEmpleado, reenviarActivacion } from "@/app/actions/usuarios";
import { listarDocumentos } from "@/lib/docs";
import { fmtCuil, fmtFecha, fmtPeriodo, tipoLabel } from "@/lib/util";

export default async function Empleado({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const sp = await searchParams;
  const actor = await requireStaff();
  const e = await q1<Row>("SELECT *, (password_hash IS NOT NULL) AS activado FROM users WHERE id=$1 AND role='empleado'", [id]);
  if (!e) notFound();
  const docs = await listarDocumentos({ empleado: id });
  const volver = `/admin/empleados/${id}`;
  return (
    <div className="space-y-6">
      <p className="text-sm"><Link className="link" href="/admin/empleados">← Empleados</Link></p>
      <Flash sp={sp} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="h1">{e.apellido}, {e.nombre}</h1>
          <p className="text-sm text-stone-600">CUIL {fmtCuil(e.cuil)} · {e.active ? (e.activado ? "Cuenta activada" : "Cuenta sin activar") : "Inactivo"} · Adhesión: {e.adhesion_at ? `${fmtFecha(e.adhesion_at)} (IP ${e.adhesion_ip})` : "pendiente"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="btn" href={`/admin/nuevo?emp=${id}&tipo=legajo`}>Agregar documento</Link>
          {e.active && (
            <form action={reenviarActivacion}><input type="hidden" name="id" value={id} /><input type="hidden" name="volver" value={volver} /><button className="btn-sec">{e.activado ? "Enviar enlace para nueva contraseña" : "Reenviar activación"}</button></form>
          )}
          {actor.role === "admin" && (
            <form action={cambiarEstadoUsuario}><input type="hidden" name="id" value={id} /><input type="hidden" name="volver" value={volver} /><button className={e.active ? "btn-danger" : "btn-sec"}>{e.active ? "Dar de baja" : "Reactivar"}</button></form>
          )}
        </div>
      </div>

      <section className="card max-w-2xl">
        <h2 className="mb-3 text-lg font-semibold">Datos</h2>
        <form action={editarEmpleado} className="space-y-3">
          <input type="hidden" name="id" value={id} />
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="apellido">Apellido</label><input id="apellido" name="apellido" required defaultValue={e.apellido} className="input" /></div>
            <div><label className="label" htmlFor="nombre">Nombre</label><input id="nombre" name="nombre" required defaultValue={e.nombre} className="input" /></div>
          </div>
          <div><label className="label" htmlFor="email">Correo electrónico (recibe avisos y códigos de firma)</label><input id="email" name="email" type="email" required defaultValue={e.email ?? ""} className="input" /></div>
          <div className="grid grid-cols-3 gap-3">
            <div><label className="label" htmlFor="legajo">Legajo</label><input id="legajo" name="legajo" defaultValue={e.legajo ?? ""} className="input" /></div>
            <div><label className="label" htmlFor="puesto">Puesto</label><input id="puesto" name="puesto" defaultValue={e.puesto ?? ""} className="input" /></div>
            <div><label className="label" htmlFor="fecha_ingreso">Ingreso</label><input id="fecha_ingreso" name="fecha_ingreso" type="date" defaultValue={e.fecha_ingreso ?? ""} className="input" /></div>
          </div>
          <p className="text-xs text-stone-500">El CUIL no se puede modificar porque identifica al firmante. Los cambios de correo quedan registrados en la auditoría.</p>
          <button className="btn">Guardar cambios</button>
        </form>
      </section>

      <section className="card overflow-x-auto p-0">
        <h2 className="px-5 pt-4 text-lg font-semibold">Legajo y documentos</h2>
        {docs.length === 0 ? <p className="p-5 text-sm text-stone-500">Sin documentos.</p> : (
          <table className="tabla mt-3">
            <thead><tr><th>Documento</th><th>Período / categoría</th><th>Estado</th><th>Publicado</th><th>Firmado</th><th>Archivos</th></tr></thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id}>
                  <td>{tipoLabel(d.tipo)}{d.titulo !== tipoLabel(d.tipo) ? ` — ${d.titulo}` : ""}</td>
                  <td>{d.periodo ? fmtPeriodo(d.periodo) : d.categoria ?? "—"}</td>
                  <td><Estado s={d.status} /></td>
                  <td>{fmtFecha(d.published_at, false)}</td>
                  <td>{d.signed_at ? fmtFecha(d.signed_at) : "—"}</td>
                  <td className="space-x-2 whitespace-nowrap">
                    <a className="link" href={`/api/doc/${d.id}?v=original`} target="_blank" rel="noreferrer">Original</a>
                    {d.signed_file_id && <a className="link" href={`/api/doc/${d.id}?v=firmado`} target="_blank" rel="noreferrer">Firmado</a>}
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
