# Portal de documentación laboral — Antiplaga Norte SRL

Web para publicar recibos de sueldo y demás documentación laboral, y para que cada empleado los firme electrónicamente.

## Qué hace

- **Carga masiva:** se sube el PDF del sistema de liquidación (una página por empleado, texto seleccionable). El sistema lo separa y asigna cada página por CUIL. Se revisa y se publica.
- **Firma del empleado:** ingreso con CUIL y contraseña, trazo dibujado y código de un solo uso enviado por correo. Puede firmar conforme o en disconformidad (con motivo obligatorio).
- **Documento firmado:** el PDF original más una leyenda al pie y una hoja de constancia con el trazo, fecha, IP, dispositivo, huella SHA-256 y código de verificación (`/verificar/CÓDIGO`).
- **Adhesión inicial:** en el primer ingreso el empleado acepta el uso del sistema; queda registrada.
- **Otros documentos:** aguinaldo, liquidación final, vacaciones, licencias, comunicados, reglamentos y legajo.
- **Seguimiento:** quién firmó y quién falta, exportación a Excel y descarga de PDF en ZIP.
- **Avisos:** correo al publicar, recordatorios automáticos diarios y manuales, pendientes visibles al ingresar.
- **Auditoría:** registro encadenado de cada acción, exportable. No existe ninguna función para borrar documentos firmados ni asientos.
- **Roles:** administrador (todo) y operador (carga y consulta; no anula, no da de baja, no configura).

## Probar en la computadora

```
npm install
npm run dev
```

Abrir http://localhost:3000. Sin configurar nada usa una base local (carpeta `.data`) y el modo demostración: los correos no salen y el código de firma se muestra en pantalla.

## Publicar en Vercel

1. Subir esta carpeta a un repositorio de GitHub e importarlo en Vercel.
2. En el proyecto de Vercel, pestaña **Storage**: crear una base **Postgres (Neon)** y conectarla. Eso define `DATABASE_URL`.
3. En **Settings → Environment Variables**, cargar las variables de `.env.example`: `SESSION_SECRET`, `APP_URL`, los datos `SMTP_*` de la casilla, `MAIL_FROM`, `CRON_SECRET` y, opcionalmente, `SETUP_KEY`.
4. Desplegar. Al abrir el sitio por primera vez aparece la **instalación inicial** para crear el administrador.
5. En **Configuración** cargar el CUIT de la empresa y enviar un correo de prueba.

Las tablas se crean solas en el primer arranque. La tarea de recordatorios corre todos los días a las 10:00 (hora de Argentina) según `vercel.json`.

## Límites y resguardo

- Cada PDF puede pesar hasta 50 MB; los archivos se suben por partes para superar el límite de 4,5 MB por envío de la plataforma.
- Los archivos se guardan en la base de datos Postgres, no en un almacenamiento público.
- Resguardo: la descarga en ZIP desde Seguimiento y la exportación de auditoría permiten guardar copias fuera del sistema. La restauración a un punto anterior depende del plan de la base de datos.
- La firma digital del empleador no está incluida; el paso queda previsto en Configuración.
