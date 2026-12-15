import { requireAdmin } from "@/lib/auth";
import { q, Row } from "@/lib/db";
import { Flash, SP } from "@/components/ui";
import { cambiarEstadoUsuario, crearUsuarioStaff, reenviarActivacion } from "@/app/actions/usuarios";
import { fmtCuil, fmtFecha } from "@/lib/util";

export default async function Usuarios({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const actor = await requireAdmin();
  const us = await q<Row>("SELECT id,cuil,nombre,apellido,email,role,active,last_login,(password_hash IS NOT NULL) AS activado FROM users WHERE role<>'empleado' ORDER BY role,apellido");
  return (
    <div className="space-y-6">
      <Flash sp={sp} />
      <h1 className="h1">Usuarios de administración</h1>
      <div className="card text-sm text-stone-700">
        <p><strong>Administrador:</strong> acceso total. Gestiona usuarios y configuración, da de baja empleados, anula documentos y descarta lotes.</p>
        <p><strong>Operador:</strong> carga y publica documentos, da de alta empleados, consulta el seguimiento, envía recordatorios y exporta. No puede anular, dar de baja ni cambiar la configuración.</p>
        <p className="mt-1 text-stone-500">Ningún rol puede borrar documentos firmados ni asientos de auditoría.</p>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="tabla">
          <thead><tr><th>Usuario</th><th>CUIL</th><th>Correo</th><th>Rol</th><th>Estado</th><th>Último ingreso</th><th></th></tr></thead>
          <tbody>
            {us.map((u) => (
              <tr key={u.id} className={u.active ? "" : "opacity-60"}>
                <td className="font-medium">{u.apellido}, {u.nombre}</td>
                <td>{fmtCuil(u.cuil)}</td>
                <td>{u.email}</td>
                <td>{u.role === "admin" ? "Administrador" : "Operador"}</td>
                <td>{!u.active ? "Inactivo" : u.activado ? "Activo" : "Sin activar"}</td>
                <td>{fmtFecha(u.last_login)}</td>
                <td className="flex flex-wrap gap-3">
                  {u.active && !u.activado && <form action={reenviarActivacion}><input type="hidden" name="id" value={u.id} /><input type="hidden" name="volver" value="/admin/usuarios" /><button className="link">Reenviar activación</button></form>}
                  {u.id !== actor.id && <form action={cambiarEstadoUsuario}><input type="hidden" name="id" value={u.id} /><input type="hidden" name="volver" value="/admin/usuarios" /><button className="link">{u.active ? "Desactivar" : "Reactivar"}</button></form>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="card max-w-2xl">
        <h2 className="mb-3 text-lg font-semibold">Nuevo usuario</h2>
        <form action={crearUsuarioStaff} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="apellido">Apellido</label><input id="apellido" name="apellido" required className="input" /></div>
            <div><label className="label" htmlFor="nombre">Nombre</label><input id="nombre" name="nombre" required className="input" /></div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div><label className="label" htmlFor="cuil">CUIL</label><input id="cuil" name="cuil" required inputMode="numeric" className="input" /></div>
            <div><label className="label" htmlFor="email">Correo</label><input id="email" name="email" type="email" required className="input" /></div>
            <div><label className="label" htmlFor="role">Rol</label><select id="role" name="role" className="input"><option value="operador">Operador</option><option value="admin">Administrador</option></select></div>
          </div>
          <button className="btn">Crear usuario</button>
        </form>
      </section>
    </div>
  );
}
