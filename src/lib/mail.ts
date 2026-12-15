import nodemailer from "nodemailer";
import { q } from "./db";
import { newId } from "./crypto";

/** Sin SMTP configurado el sistema funciona en "modo demostración": los correos no salen y quedan registrados. */
export function modoDemo(): boolean {
  return !process.env.SMTP_HOST;
}

export function remitente(): string {
  return process.env.MAIL_FROM || "Antiplaga Norte SRL <manuel@antiplaganorte.com.ar>";
}

function html(texto: string): string {
  const esc = texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const conLinks = esc.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1">$1</a>');
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1c1f1d;max-width:560px">
<p style="font-weight:bold;color:#14532d;font-size:17px;margin:0 0 12px">Antiplaga Norte SRL</p>
${conLinks.split(/\n\n+/).map((p) => `<p style="margin:0 0 12px">${p.replace(/\n/g, "<br>")}</p>`).join("")}
<p style="color:#777;font-size:12px;margin-top:24px">Mensaje automático del portal de documentación laboral.</p></div>`;
}

export async function enviarMail(opts: { to: string | null | undefined; subject: string; text: string; reservado?: boolean }): Promise<boolean> {
  const { to, subject, text } = opts;
  if (!to) return false;
  const demo = modoDemo();
  // El cuerpo de mensajes con códigos o enlaces de acceso no se guarda en producción.
  const cuerpo = opts.reservado && !demo ? "(contenido reservado)" : text;
  let status = "demo";
  let error: string | null = null;
  if (!demo) {
    try {
      const port = Number(process.env.SMTP_PORT || 465);
      const t = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: port === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      });
      await t.sendMail({ from: remitente(), to, subject, text, html: html(text) });
      status = "enviado";
    } catch (e) {
      status = "error";
      error = e instanceof Error ? e.message.slice(0, 500) : "error";
    }
  } else {
    console.log(`[correo demo] Para: ${to} | ${subject}\n${text}\n`);
  }
  await q("INSERT INTO emails (id,to_addr,subject,body,status,error) VALUES ($1,$2,$3,$4,$5,$6)", [newId(), to, subject, cuerpo, status, error]);
  return status !== "error";
}
