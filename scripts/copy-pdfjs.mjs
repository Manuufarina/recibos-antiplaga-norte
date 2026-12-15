// Copia el visor de PDF (pdf.js) a /public para servirlo desde el propio sitio.
import { cpSync, mkdirSync } from "node:fs";
mkdirSync("public/pdfjs", { recursive: true });
for (const f of ["pdf.min.mjs", "pdf.worker.min.mjs"]) {
  cpSync(`node_modules/pdfjs-dist/legacy/build/${f}`, `public/pdfjs/${f}`);
}
