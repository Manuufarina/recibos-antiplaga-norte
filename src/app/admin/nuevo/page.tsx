import { requireStaff } from "@/lib/auth";
import { q, Row } from "@/lib/db";
import { Flash, SP } from "@/components/ui";
import { nuevoDocumento } from "@/app/actions/documentos";
import FormConArchivo from "@/components/FormConArchivo";
import { CATEGORIAS_LEGAJO, TIPOS } from "@/lib/util";

export const maxDuration = 60;

export default async function Nuevo({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await requireStaff();
  const empleados = await q<Row>("SELECT id,apellido,nombre FROM users WHERE role='empleado' AND active ORDER BY apellido,nombre");
  const pre = typeof sp.emp === "string" ? sp.emp : "";
  const tipoPre = typeof sp.tipo === "string" && sp.tipo in TIPOS ? sp.tipo : "comunicado";
  return (
    <div className="max-w-2xl">
      <Flash sp={sp} />
      <section className="card">
        <h1 className="h1 mb-1">Nuevo documento</h1>
        <p className="mb-4 text-sm text-stone-600">Para comunicados, reglamentos, notificaciones de vacaciones, licencias, documentación del legajo o un recibo individual. El mismo PDF se entrega a cada destinatario y cada uno lo firma por separado.</p>
        <FormConArchivo action={nuevoDocumento} boton="Publicar documento">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="tipo">Tipo</label>
              <select id="tipo" name="tipo" defaultValue={tipoPre} className="input">{Object.entries(TIPOS).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select>
            </div>
            <div>
              <label className="label" htmlFor="categoria">Categoría (solo legajo)</label>
              <select id="categoria" name="categoria" className="input">{CATEGORIAS_LEGAJO.map((c) => <option key={c}>{c}</option>)}</select>
            </div>
          </div>
          <div><label className="label" htmlFor="titulo">Título</label><input id="titulo" name="titulo" required maxLength={120} className="input" placeholder="Ej.: Vacaciones 2026, Reglamento interno, Entrega de EPP" /></div>
          <div><label className="label" htmlFor="periodo">Período (opcional)</label><input id="periodo" name="periodo" type="month" className="input max-w-xs" /></div>
          <div><label className="label" htmlFor="archivo">Archivo PDF (hasta 50 MB)</label><input id="archivo" name="archivo" type="file" accept="application/pdf" required className="input" /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="requiere_firma" defaultChecked className="h-4 w-4" /> Requiere firma del empleado</label>
          <fieldset className="space-y-2">
            <legend className="label">Destinatarios</legend>
            <label className="flex items-center gap-2 text-sm"><input type="radio" name="alcance" value="todos" defaultChecked={!pre} /> Todos los empleados activos ({empleados.length})</label>
            <label className="flex items-center gap-2 text-sm"><input type="radio" name="alcance" value="elegidos" defaultChecked={!!pre} /> Solo los que marque:</label>
            <div className="grid max-h-56 grid-cols-1 gap-1 overflow-y-auto rounded-md border border-stone-200 p-3 sm:grid-cols-2">
              {empleados.length === 0 && <span className="text-sm text-stone-500">No hay empleados activos.</span>}
              {empleados.map((e) => (
                <label key={e.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="dest" value={e.id} defaultChecked={pre === e.id} /> {e.apellido}, {e.nombre}</label>
              ))}
            </div>
          </fieldset>
        </FormConArchivo>
      </section>
    </div>
  );
}
