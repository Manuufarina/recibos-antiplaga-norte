import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { q, Row } from "@/lib/db";
import { Flash, SP } from "@/components/ui";
import { crearEmpleado, importarEmpleados, reenviarActivacion } from "@/app/actions/usuarios";
import { fmtCuil, fmtFecha } from "@/lib/util";

export default async function Empleados({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await requireStaff();
  const emps = await q<Row>(
    `SELECT u.id,u.cuil,u.nombre,u.apellido,u.email,u.legajo,u.puesto,u.active,u.adhesion_at,u.last_login,(u.password_hash IS NOT NULL) AS activado,
            (SELECT count(*)::int FROM documents d WHERE d.user_id=u.id AND d.status='pendiente') AS pendientes
     FROM users u WHERE u.role='empleado' ORDER BY u.active DESC, u.apellido, u.nombre`,
  );
  return (
    <div className="space-y-6">
      <Flash sp={sp} />
      <h1 className="h1">Empleados</h1>
      <div className="card overflow-x-auto p-0">
        {emps.length === 0 ? <p className="p-5 text-sm text-stone-500">Todavía no cargaste empleados. Usá el formulario de abajo.</p> : (
          <table className="tabla">
            <thead><tr><th>Empleado</th><th>CUIL</th><th>Correo</th><th>Cuenta</th><th>Adhesión</th><th>Pendientes</th><th>Último ingreso</th><th></th></tr></thead>
            <tbody>
              {emps.map((e) => (
                <tr key={e.id} className={e.active ? "" : "opacity-60"}>
                  <td><Link className="link font-medium" href={`/admin/empleados/${e.id}`}>{e.apellido}, {e.nombre}</Link>{e.legajo && <div className="text-xs text-stone-500">Legajo {e.legajo}</div>}</td>
                  <td className="whitespace-nowrap">{fmtCuil(e.cuil)}</td>
                  <td>{e.email || <span className="badge bg-red-100 text-red-700">Falta correo</span>}</td>
                  <td>{!e.active ? <span className="badge bg-stone-200 text-stone-700">Inactivo</span> : e.activado ? <span className="badge bg-green-100 text-green-800">Activada</span> : <span className="badge bg-amber-100 text-amber-800">Sin activar</span>}</td>
                  <td>{e.adhesion_at ? fmtFecha(e.adhesion_at, false) : "—"}</td>
                  <td>{e.pendientes}</td>
                  <td>{fmtFecha(e.last_login)}</td>
                  <td>{e.active && !e.activado && e.email && <form action={reenviarActivacion}><input type="hidden" name="id" value={e.id} /><button className="link whitespace-nowrap">Reenviar activación</button></form>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 text-lg font-semibold">Alta de empleado</h2>
          <form action={crearEmpleado} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label" htmlFor="apellido">Apellido</label><input id="apellido" name="apellido" required className="input" /></div>
              <div><label className="label" htmlFor="nombre">Nombre</label><input id="nombre" name="nombre" required className="input" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label" htmlFor="cuil">CUIL</label><input id="cuil" name="cuil" required inputMode="numeric" className="input" placeholder="20-12345678-9" /></div>
              <div><label className="label" htmlFor="email">Correo electrónico</label><input id="email" name="email" type="email" required className="input" /></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div><label className="label" htmlFor="legajo">Legajo</label><input id="legajo" name="legajo" className="input" /></div>
              <div><label className="label" htmlFor="puesto">Puesto</label><input id="puesto" name="puesto" className="input" /></div>
              <div><label className="label" htmlFor="fecha_ingreso">Ingreso</label><input id="fecha_ingreso" name="fecha_ingreso" type="date" className="input" /></div>
            </div>
            <p className="text-xs text-stone-500">Al guardar, el empleado recibe por correo un enlace para elegir su contraseña. El CUIL debe coincidir con el que figura en sus recibos.</p>
            <button className="btn">Crear empleado</button>
          </form>
        </section>

        <section className="card">
          <h2 className="mb-3 text-lg font-semibold">Importar varios</h2>
          <form action={importarEmpleados} className="space-y-3">
            <label className="label" htmlFor="csv">Una línea por empleado, con los datos separados por punto y coma (podés pegar desde Excel)</label>
            <textarea id="csv" name="csv" rows={7} required className="input font-mono text-xs" placeholder={"Apellido;Nombre;CUIL;Correo;Legajo;Puesto;Fecha de ingreso\nPérez;Juan;20-12345678-9;juan@ejemplo.com;12;Operario;2021-03-01"} />
            <button className="btn-sec">Importar</button>
          </form>
        </section>
      </div>
    </div>
  );
}
