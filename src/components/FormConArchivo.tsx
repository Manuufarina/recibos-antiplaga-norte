"use client";

import { useRef, useState, useTransition } from "react";
import { subirParte } from "@/app/actions/subida";

const TAM = 2.5 * 1024 * 1024;
const MAX = 50 * 1024 * 1024;

/** Formulario con un PDF en el campo "archivo": lo sube por partes y después envía el resto de los datos. */
export default function FormConArchivo({ action, boton, children }: { action: (fd: FormData) => Promise<void>; boton: string; children: React.ReactNode }) {
  const [estado, setEstado] = useState("");
  const [error, setError] = useState("");
  const [, iniciar] = useTransition();
  const ocupado = useRef(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado.current) return;
    setError("");
    const fd = new FormData(e.currentTarget);
    const f = fd.get("archivo");
    if (!(f instanceof File) || f.size === 0) return setError("Seleccioná un archivo PDF.");
    if (f.size > MAX) return setError(`El archivo pesa ${(f.size / 1048576).toFixed(1)} MB y el máximo es 50 MB.`);
    ocupado.current = true;
    try {
      fd.delete("archivo");
      const id = crypto.randomUUID();
      const total = Math.ceil(f.size / TAM);
      for (let i = 0; i < total; i++) {
        setEstado(`Subiendo archivo… ${Math.round((i / total) * 100)}%`);
        const p = new FormData();
        p.set("id", id);
        p.set("idx", String(i));
        p.set("parte", f.slice(i * TAM, (i + 1) * TAM), "parte");
        const r = await subirParte(p);
        if (!r.ok) throw new Error(r.error || "No se pudo subir el archivo.");
      }
      fd.set("upload_id", id);
      fd.set("archivo_nombre", f.name);
      setEstado("Procesando el documento…");
      iniciar(async () => {
        try {
          await action(fd);
        } finally {
          ocupado.current = false;
          setEstado("");
        }
      });
    } catch (err) {
      ocupado.current = false;
      setEstado("");
      setError(err instanceof Error && err.message ? err.message : "No se pudo subir el archivo. Probá de nuevo.");
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      {children}
      {error && <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn" disabled={!!estado}>{boton}</button>
        {estado && <span className="text-sm text-stone-600" role="status">{estado}</span>}
      </div>
    </form>
  );
}
