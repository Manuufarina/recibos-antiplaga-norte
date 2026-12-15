"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { firmar, solicitarCodigo } from "@/app/actions/firma";

export default function Firmar({ docId, admiteDisconformidad }: { docId: string; admiteDisconformidad: boolean }) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);
  const trazo = useRef(0);
  const [hayFirma, setHayFirma] = useState(false);
  const [leido, setLeido] = useState(false);
  const [conformidad, setConformidad] = useState("conforme");
  const [observacion, setObservacion] = useState("");
  const [codigo, setCodigo] = useState("");
  const [codigoEnviado, setCodigoEnviado] = useState<string | null>(null);
  const [demo, setDemo] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    const c = canvasRef.current!;
    const ctx = c.getContext("2d")!;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0b1f4d";
  }, []);

  function punto(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  }
  const ultimo = useRef({ x: 0, y: 0 });
  function abajo(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    canvasRef.current!.setPointerCapture(e.pointerId);
    dibujando.current = true;
    ultimo.current = punto(e);
  }
  function mover(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!dibujando.current) return;
    const p = punto(e);
    const ctx = canvasRef.current!.getContext("2d")!;
    ctx.beginPath();
    ctx.moveTo(ultimo.current.x, ultimo.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    trazo.current += Math.hypot(p.x - ultimo.current.x, p.y - ultimo.current.y);
    ultimo.current = p;
    if (trazo.current > 120) setHayFirma(true);
  }
  function arriba() {
    dibujando.current = false;
  }
  function borrar() {
    const c = canvasRef.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    trazo.current = 0;
    setHayFirma(false);
  }

  const disconforme = admiteDisconformidad && conformidad === "disconforme";
  const datosCompletos = leido && hayFirma && (!disconforme || observacion.trim().length >= 5);

  async function pedirCodigo() {
    setError("");
    setOcupado(true);
    const r = await solicitarCodigo(docId);
    setOcupado(false);
    if (!r.ok) return setError(r.error || "No se pudo enviar el código.");
    setCodigoEnviado(r.email || "tu correo");
    setDemo(r.demoCodigo || null);
  }

  async function confirmar() {
    setError("");
    setOcupado(true);
    const r = await firmar({ docId, conformidad, observacion, firma: canvasRef.current!.toDataURL("image/png"), codigo });
    if (!r.ok) {
      setOcupado(false);
      return setError(r.error || "No se pudo firmar.");
    }
    router.replace(`/documento/${docId}?ok=${encodeURIComponent("Firma registrada. Ya podés descargar tu copia firmada.")}`);
    router.refresh();
  }

  return (
    <div className="card space-y-5">
      <h2 className="text-lg font-semibold">Firmar documento</h2>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1 h-4 w-4" checked={leido} onChange={(e) => setLeido(e.target.checked)} />
        <span>Leí el documento completo.</span>
      </label>

      {admiteDisconformidad && (
        <fieldset className="space-y-2 text-sm">
          <legend className="label">¿Cómo firmás?</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="conf" checked={conformidad === "conforme"} onChange={() => setConformidad("conforme")} /> Recibí conforme
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="conf" checked={conformidad === "disconforme"} onChange={() => setConformidad("disconforme")} /> Firmo en disconformidad
          </label>
        </fieldset>
      )}

      {(disconforme || !admiteDisconformidad) && (
        <div>
          <label className="label" htmlFor="obs">{disconforme ? "Motivo de la disconformidad (obligatorio)" : "Observación (opcional)"}</label>
          <textarea id="obs" className="input" rows={3} maxLength={1000} value={observacion} onChange={(e) => setObservacion(e.target.value)} />
        </div>
      )}

      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="label mb-0">Dibujá tu firma</span>
          <button type="button" className="link text-sm" onClick={borrar}>Borrar</button>
        </div>
        <canvas
          ref={canvasRef}
          width={640}
          height={220}
          aria-label="Recuadro para dibujar la firma"
          className="w-full touch-none rounded-md border-2 border-dashed border-stone-300 bg-white"
          onPointerDown={abajo}
          onPointerMove={mover}
          onPointerUp={arriba}
          onPointerCancel={arriba}
        />
        <p className="mt-1 text-xs text-stone-500">Firmá con el dedo o con el mouse dentro del recuadro.</p>
      </div>

      {error && <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}

      {!codigoEnviado ? (
        <div>
          <button type="button" className="btn w-full sm:w-auto" disabled={!datosCompletos || ocupado} onClick={pedirCodigo}>
            {ocupado ? "Enviando…" : "Enviar código a mi correo"}
          </button>
          {!datosCompletos && <p className="mt-2 text-xs text-stone-500">Completá los pasos anteriores para continuar.</p>}
        </div>
      ) : (
        <div className="space-y-3 rounded-md border border-stone-200 bg-stone-50 p-4">
          <p className="text-sm">Te enviamos un código de 6 dígitos a <strong>{codigoEnviado}</strong>. Vence en 10 minutos.</p>
          {demo && <p className="rounded bg-amber-100 px-3 py-2 text-sm text-amber-900">Modo demostración (sin correo configurado). Código: <strong>{demo}</strong></p>}
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="label" htmlFor="codigo">Código</label>
              <input id="codigo" className="input w-40 text-center text-lg tracking-widest" inputMode="numeric" maxLength={6} autoComplete="one-time-code" value={codigo} onChange={(e) => { setError(""); setCodigo(e.target.value.replace(/\D/g, "")); }} />
            </div>
            <button type="button" className="btn" disabled={codigo.length !== 6 || !datosCompletos || ocupado} onClick={confirmar}>
              {ocupado ? "Firmando…" : disconforme ? "Firmar en disconformidad" : "Firmar"}
            </button>
            <button type="button" className="link text-sm" disabled={ocupado} onClick={pedirCodigo}>Reenviar código</button>
          </div>
        </div>
      )}
    </div>
  );
}
