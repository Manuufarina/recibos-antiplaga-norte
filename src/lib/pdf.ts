import { PDFDocument, PDFFont, StandardFonts, rgb } from "pdf-lib";
import { cuilValido, fmtCuil } from "./util";

/** Texto de cada página del PDF (requiere PDF con texto seleccionable). */
export async function textoPorPagina(bytes: Uint8Array): Promise<string[]> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: false });
  return text as string[];
}

/** CUIL/CUIT válidos encontrados en un texto, sin repetir y en orden de aparición. */
export function cuilsEn(texto: string): string[] {
  const out: string[] = [];
  const re = /(?<!\d)(20|23|24|25|26|27|30|33|34)[-\s.]?(\d{8})[-\s.]?(\d)(?!\d)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto))) {
    const c = m[1] + m[2] + m[3];
    if (cuilValido(c) && !out.includes(c)) out.push(c);
  }
  return out;
}

const ROTULOS = /(apellidos?\s*(?:y|\/|,)\s*nombres?|nombres?\s*(?:y|\/|,)\s*apellidos?|apellido\/s\s*y\s*nombre\/s|empleado\/a|empleado|beneficiario|trabajador(?:\/a)?|nombre\s*completo|nombre)\s*[:.\-]?\s+/gi;
const CORTE = /\b(c\.?u\.?i\.?l\.?|c\.?u\.?i\.?t\.?|d\.?n\.?i\.?|legajo|leg\.|fecha|categor[ií]a|secci[oó]n|sector|tarea|puesto|cargo|ingreso|antig[uü]edad|domicilio|per[ií]odo|sueldo|b[aá]sico|convenio|obra\s+social|banco|calificaci[oó]n|n[°ºo]\.?|nro\.?|documento|estado|sindicato|modalidad|lugar|remuneraci[oó]n|liquidaci[oó]n|recibo|empresa|empleador)\b/i;

const ENCABEZADO = /\b(legajo|c\.?u\.?i\.?l\.?|c\.?u\.?i\.?t\.?|d\.?n\.?i\.?|categor[ií]a|secci[oó]n|fecha|ingreso|antig[uü]edad|per[ií]odo|convenio|remuneraci[oó]n|liquidaci[oó]n)\b/i;

function capitalizar(s: string): string {
  return s.toLowerCase().replace(/(^|[\s'-])([a-záéíóúñü])/g, (_, a, b) => a + b.toUpperCase());
}

function armarNombre(crudo: string): { apellido: string; nombre: string } | null {
  const resto = crudo.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü',. -]/g, " ").replace(/\s+/g, " ").trim().replace(/[,.\- ]+$/, "");
  const palabras = resto.split(/[\s,]+/).filter((w) => w.length > 1);
  if (palabras.length < 2 || palabras.length > 6 || resto.length < 5) return null;
  let apellido: string;
  let nombre: string;
  if (resto.includes(",")) {
    const [a, ...b] = resto.split(",");
    apellido = a.trim();
    nombre = b.join(" ").trim();
  } else {
    // Apellidos con partícula: "De la Cruz", "Del Valle", "San Martín".
    let k = 0;
    while (k < palabras.length - 2 && /^(de|del|la|las|los|da|di|do|dos|van|von|san|santa)$/i.test(palabras[k])) k++;
    apellido = palabras.slice(0, k + 1).join(" ");
    nombre = palabras.slice(k + 1).join(" ");
  }
  if (!apellido || !nombre) return null;
  return { apellido: capitalizar(apellido).slice(0, 60), nombre: capitalizar(nombre).slice(0, 60) };
}

/**
 * Lee el nombre por su ubicación en la página: el texto que está debajo del recuadro
 * "APELLIDO Y NOMBRES" y a la izquierda de la columna "N° LEGAJO".
 */
export async function nombresPorPosicion(bytes: Uint8Array): Promise<({ apellido: string; nombre: string } | null)[]> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const out: ({ apellido: string; nombre: string } | null)[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    let hallado: { apellido: string; nombre: string } | null = null;
    try {
      const page = await pdf.getPage(n);
      const tc = await page.getTextContent();
      /* eslint-disable @typescript-eslint/no-explicit-any */
      const items = (tc.items as any[])
        .filter((i) => typeof i.str === "string" && i.str.trim())
        .map((i) => ({ s: i.str.trim() as string, x: i.transform[4] as number, y: i.transform[5] as number, h: (i.height as number) || 8, w: (i.width as number) || 0 }));
      const rotulos = items.filter((i) => /apellido/i.test(i.s) && !/[a-záéíóúñ]{3,}\s*:\s*\S/i.test(i.s.replace(/apellidos?\s*(y|\/|,)?\s*nombres?/i, "")));
      for (const r of rotulos) {
        // El nombre va centrado en su columna: se delimita entre el encabezado anterior y "N° LEGAJO".
        const enLinea = (i: { y: number }) => Math.abs(i.y - r.y) <= Math.max(8, r.h * 1.5);
        const legajo = items.find((i) => /legajo/i.test(i.s) && enLinea(i) && i.x > r.x);
        const limite = legajo ? legajo.x - 2 : r.x + r.w + 140;
        const previos = items.filter((i) => i !== r && enLinea(i) && i.x < r.x).map((i) => i.x + i.w);
        const desde = previos.length ? Math.max(...previos) + 2 : r.x - 140;
        const debajo = items.filter(
          (i) => i.y < r.y - 2 && i.y > r.y - 70 && i.x >= desde && i.x < limite && /^[^\d]*[A-Za-zÁÉÍÓÚÑÜáéíóúñü]{2,}/.test(i.s),
        );
        const lineas = [...new Set(debajo.map((i) => Math.round(i.y)))].sort((a, b) => b - a);
        for (const y of lineas) {
          // Si el nombre viene pegado al legajo o al CUIL en el mismo tramo de texto, se corta en el primer número.
          const texto = debajo.filter((i) => Math.abs(i.y - y) <= 3).sort((a, b) => a.x - b.x).map((i) => i.s).join(" ").split(/\d/)[0];
          if (/^(y\s+)?nombres?\.?$/i.test(texto.trim()) || ENCABEZADO.test(texto)) continue; // segunda línea del rótulo u otro encabezado
          hallado = armarNombre(texto);
          if (hallado) break;
        }
        if (hallado) break;
      }
    } catch {
      hallado = null;
    }
    out.push(hallado);
  }
  return out;
}

/** Intenta leer el apellido y nombre del empleado en el texto de un recibo. Devuelve null si no lo encuentra. */
export function nombreEn(texto: string): { apellido: string; nombre: string } | null {
  const plano = texto.replace(/\s+/g, " ");
  ROTULOS.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ROTULOS.exec(plano))) {
    let resto = plano.slice(m.index + m[0].length, m.index + m[0].length + 90);
    const corte = resto.search(CORTE);
    if (corte >= 0) resto = resto.slice(0, corte);
    resto = resto.split(/\d/)[0].replace(/[:;|]+.*$/, "");
    const n = armarNombre(resto);
    if (n) return n;
  }
  return null;
}

export async function contarPaginas(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getPageCount();
}

/** Divide el original en un PDF por grupo de páginas (base 0), leyéndolo una sola vez. */
export async function dividirPdf(bytes: Uint8Array, grupos: number[][]): Promise<Uint8Array[]> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const partes: Uint8Array[] = [];
  for (const paginas of grupos) {
    const out = await PDFDocument.create();
    const copiadas = await out.copyPages(src, paginas);
    copiadas.forEach((p) => out.addPage(p));
    partes.push(await out.save());
  }
  return partes;
}

/** La tipografía estándar del PDF no admite caracteres fuera de Latin-1. */
function limpio(s: string): string {
  return s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7E\xA1-\xFF\n]/g, "");
}

function partir(texto: string, font: PDFFont, size: number, ancho: number): string[] {
  const lineas: string[] = [];
  for (const parrafo of limpio(texto).split("\n")) {
    let actual = "";
    for (const palabra of parrafo.split(/\s+/)) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (font.widthOfTextAtSize(prueba, size) > ancho && actual) {
        lineas.push(actual);
        actual = palabra;
      } else actual = prueba;
    }
    lineas.push(actual);
  }
  return lineas;
}

export type DatosFirma = {
  empresa: { razon: string; cuit: string };
  documento: string;
  periodo: string;
  firmante: string;
  cuil: string;
  fecha: string;
  ip: string;
  userAgent: string;
  conformidad: "conforme" | "disconforme" | "notificado";
  observacion: string;
  hashOriginal: string;
  codigo: string;
  urlVerificacion: string;
  firmaPng: Uint8Array;
};

const LEYENDA: Record<DatosFirma["conformidad"], string> = {
  conforme: "RECIBÍ CONFORME",
  disconforme: "FIRMADO EN DISCONFORMIDAD",
  notificado: "NOTIFICADO",
};

/** Agrega la firma al documento: leyenda al pie de cada página + hoja de constancia con el trazo y los datos de la operación. */
export async function firmarPdf(original: Uint8Array, d: DatosFirma): Promise<Uint8Array> {
  const doc = await PDFDocument.load(original, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const img = await doc.embedPng(d.firmaPng);
  const gris = rgb(0.25, 0.25, 0.25);

  const pie = limpio(`Firma electrónica: ${d.firmante} - CUIL ${fmtCuil(d.cuil)} - ${d.fecha} - ${LEYENDA[d.conformidad]} - Verificación ${d.codigo}`);
  for (const page of doc.getPages()) {
    const { width } = page.getSize();
    let size = 7;
    while (size > 4.5 && font.widthOfTextAtSize(pie, size) > width - 24) size -= 0.25;
    page.drawText(pie, { x: 12, y: 8, size, font, color: gris });
  }

  const page = doc.addPage([595.28, 841.89]);
  const M = 56;
  let y = 780;
  page.drawText(limpio(d.empresa.razon), { x: M, y, size: 11, font: bold, color: gris });
  if (d.empresa.cuit) page.drawText(`CUIT ${fmtCuil(d.empresa.cuit)}`, { x: M, y: y - 14, size: 9, font, color: gris });
  y -= 48;
  page.drawText("Constancia de firma electrónica", { x: M, y, size: 18, font: bold });
  y -= 14;
  page.drawLine({ start: { x: M, y }, end: { x: 595.28 - M, y }, thickness: 0.8, color: gris });
  y -= 26;

  const fila = (k: string, v: string) => {
    page.drawText(k, { x: M, y, size: 9.5, font: bold, color: gris });
    const lineas = partir(v || "-", font, 10, 595.28 - M * 2 - 140);
    for (const l of lineas) {
      page.drawText(l, { x: M + 140, y, size: 10, font });
      y -= 14;
    }
    y -= 5;
  };
  fila("Documento", d.documento);
  if (d.periodo) fila("Período", d.periodo);
  fila("Firmante", d.firmante);
  fila("CUIL", fmtCuil(d.cuil));
  fila("Fecha y hora", `${d.fecha} (hora de Argentina)`);
  fila("Carácter de la firma", LEYENDA[d.conformidad]);
  if (d.observacion) fila("Observación del firmante", d.observacion);
  fila("Autenticación", "Ingreso con CUIL y contraseña personal, más código de un solo uso enviado al correo electrónico registrado del firmante.");
  fila("Dirección IP", d.ip);
  fila("Dispositivo", d.userAgent);
  fila("Huella SHA-256 del original", d.hashOriginal);
  fila("Código de verificación", d.codigo);
  fila("Verificación en línea", d.urlVerificacion);

  y -= 10;
  page.drawText("Firma", { x: M, y, size: 9.5, font: bold, color: gris });
  const maxW = 240;
  const maxH = 110;
  const esc = Math.min(maxW / img.width, maxH / img.height);
  const w = img.width * esc;
  const h = img.height * esc;
  page.drawRectangle({ x: M + 140, y: y - maxH - 6, width: maxW + 12, height: maxH + 12, borderColor: rgb(0.7, 0.7, 0.7), borderWidth: 0.6 });
  page.drawImage(img, { x: M + 146 + (maxW - w) / 2, y: y - maxH + (maxH - h) / 2, width: w, height: h });
  y -= maxH + 34;

  const nota =
    "El firmante accedió al documento con sus credenciales personales y lo suscribió mediante firma electrónica en los términos de la Ley 25.506. " +
    "La huella SHA-256 identifica de manera única el contenido del documento original al momento de la firma.";
  for (const l of partir(nota, font, 8.5, 595.28 - M * 2)) {
    page.drawText(l, { x: M, y, size: 8.5, font, color: gris });
    y -= 12;
  }

  doc.setProducer("Portal de documentación laboral");
  return doc.save();
}
