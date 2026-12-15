"use client";

import { useEffect, useRef, useState } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
function cargarPdfjs(): Promise<any> {
  const w = window as any;
  if (w.__pdfjs) return Promise.resolve(w.__pdfjs);
  if (!w.__pdfjsCarga) {
    w.__pdfjsCarga = new Promise((resolve, reject) => {
      window.addEventListener("pdfjs-listo", () => resolve(w.__pdfjs), { once: true });
      const s = document.createElement("script");
      s.type = "module";
      s.textContent = `import * as p from "/pdfjs/pdf.min.mjs"; p.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs"; window.__pdfjs = p; window.dispatchEvent(new Event("pdfjs-listo"));`;
      s.onerror = reject;
      document.head.appendChild(s);
      setTimeout(() => reject(new Error("tiempo agotado")), 20000);
    });
  }
  return w.__pdfjsCarga;
}

export default function PdfVisor({ url }: { url: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");

  useEffect(() => {
    let cancelado = false;
    (async () => {
      try {
        const pdfjs = await cargarPdfjs();
        const pdf = await pdfjs.getDocument({ url }).promise;
        const cont = ref.current;
        if (!cont || cancelado) return;
        cont.innerHTML = "";
        const ancho = cont.clientWidth;
        for (let n = 1; n <= pdf.numPages; n++) {
          const page = await pdf.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const viewport = page.getViewport({ scale: (ancho / base.width) * dpr });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.style.width = "100%";
          canvas.style.display = "block";
          canvas.style.marginBottom = "8px";
          canvas.style.border = "1px solid #e7e5e4";
          if (cancelado) return;
          cont.appendChild(canvas);
          await page.render({ canvasContext: canvas.getContext("2d"), viewport, canvas }).promise;
        }
        if (!cancelado) setEstado("listo");
      } catch {
        if (!cancelado) setEstado("error");
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [url]);

  return (
    <div>
      {estado === "cargando" && <p className="py-6 text-center text-sm text-stone-500">Cargando documento…</p>}
      {estado === "error" && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No se pudo mostrar el documento en pantalla. <a className="link" href={url} target="_blank" rel="noreferrer">Abrilo en una pestaña nueva</a>.
        </p>
      )}
      <div ref={ref} />
    </div>
  );
}
