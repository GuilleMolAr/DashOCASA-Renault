# OCASA Control Operativo RC60

Aplicación web de analítica operativa y trazabilidad logística para reportes **SAP RC60** de **OCASA Logística General**.

## Capacidades principales

- **Resumen y Estadísticas**: KPIs consolidados entre snapshots, avance de confirmación final de pedidos y fluctuación mensual desglosable por tipo (`LOCAL`, `GARANTIA`, `EXPORTACION`) y `Clase Ord.Vtas.`.
- **Confirmación estricta de pedidos**: un pedido (`Ord.Vtas.`) se considera confirmado únicamente cuando el 100% de sus posiciones tienen `Nro. Bulto` informado y `Est.Bulto = "Ciclo control Finalizado"`.
- **Trazabilidad e historial entre snapshots**: seguimiento etapa por etapa (`Ord.Vtas.` -> `Entrega` -> `OT` -> `Picking` -> `Nro. Bulto` -> `Confirmación Final`) y evolución temporal comparada entre archivos de snapshot.
- **OTs de Alto Valor no trabajadas a tiempo**: selección dinámica de columna de importe (`Importe OT`, `Imp.Asig.`, `Importe Ent.`, `Importe Picking`, `Imp.Ana.`, `Precio Neto`), umbral por monto fijo o percentil, límite de horas desde creación de OT y exportación a CSV.
- **Factor abierto de fecha de vencimiento**: motor configurable de reglas por `Clase Ord.Vtas.` y fecha base SAP (`Fecha reparto`, `Fecha creación OT`, `Fecha asignación`, `Fecha Ord.Vtas.`), preparado para operar en modo de evaluación sin fallar mientras se confirma la regla definitiva.
- **Lectura desde Google Drive + Carga local `.xls`**: conecta automáticamente con la carpeta de Drive configurada mediante Service Account y excluye archivos que contengan `"RESUMEN"` en el nombre. Incluye modo de carga manual y generador de lote `.xls` de prueba.

## Estructura del proyecto

- `api/_driveClient.ts`: cliente compartido de Google Drive API v3 (autenticación por Service Account vía `google-auth-library`).
- `api/drive/status.ts` y `api/drive/sync.ts`: Vercel Serverless Functions para verificar credenciales y descargar los reportes `.xls`.
- `server.ts`: servidor Express + Vite para desarrollo local y ejecución Node.
- `src/lib/sapParser.ts`: parser de nombres `RC60_<TIPO>[_<CENTRO>]_<dd-mm-yyyy>_<hhmmss>.xls` y hojas `.xls`/`.xlsx`/TSV de SAP (41 columnas).
- `src/lib/analytics.ts`: motor de consolidación de snapshots, confirmación de bultos, fluctuación mensual, detección de OTs de alto valor y evaluación de vencimientos.
- `vercel.json`: configuración de build Vite y funciones serverless para Vercel.

## Despliegue en GitHub y Vercel con Google Drive

1. **Crear Service Account en Google Cloud**
   - Ingresá a Google Cloud Console y habilitá **Google Drive API**.
   - Creá una **Cuenta de Servicio (Service Account)** y generá una clave en formato **JSON**.
2. **Compartir la carpeta de Drive**
   - Abrí la carpeta de Google Drive `1vpo9b2PTC_4Vypec64tM2LchYJpSoTmI`.
   - Compartila con el `client_email` de la Service Account con permiso de **Lector**.
3. **Subir a GitHub e importar en Vercel**
   - Subí este repositorio a GitHub e importalo en Vercel (Framework Preset: `Vite`).
4. **Configurar Environment Variables en Vercel**
   - `GOOGLE_DRIVE_FOLDER_ID`: `1vpo9b2PTC_4Vypec64tM2LchYJpSoTmI`
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL`: el `client_email` de la Service Account
   - `GOOGLE_PRIVATE_KEY`: el campo `private_key` del JSON (conservando los `\n`)
   - *(Alternativamente podés usar una sola variable `GOOGLE_SERVICE_ACCOUNT_JSON` con el JSON completo en una línea).*
   - Guardá y redeployá el proyecto.

## Desarrollo local

```bash
npm install
npm run dev
```
