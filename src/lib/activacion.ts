import { Row } from "./db";
import { User, baseUrl, crearToken, reqCtx } from "./auth";
import { audit } from "./audit";
import { enviarMail, modoDemo } from "./mail";

/** Envía al usuario el enlace para elegir su contraseña. Devuelve un texto extra solo en modo demostración. */
export async function enviarActivacion(u: Row, actor: User): Promise<string> {
  if (!u.email) return "";
  const t = await crearToken(u.id, "activacion", 72);
  const url = `${await baseUrl()}/clave/${t}`;
  await enviarMail({
    to: u.email,
    subject: "Activá tu cuenta del portal de documentación laboral",
    text: `Hola ${u.nombre}:\n\nAntiplaga Norte SRL te dio de alta en el portal donde vas a recibir y firmar tus recibos de sueldo y demás documentación laboral.\n\nTu usuario es tu CUIL: ${u.cuil}\n\nPara elegir tu contraseña ingresá a este enlace (válido por 72 horas):\n${url}`,
    reservado: true,
  });
  await audit({ ...(await reqCtx()), user: actor }, "activacion_enviada", "usuario", u.id, u.email);
  // En modo demostración (sin correo configurado) se muestra el enlace para poder probar el circuito.
  return modoDemo() ? ` Modo demostración, enlace de activación: ${url}` : "";
}
