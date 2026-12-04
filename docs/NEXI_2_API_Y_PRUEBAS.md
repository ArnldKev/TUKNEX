# NEXI 2.0: API y validación local

Módulo aditivo: no cambia solicitudes, cotizaciones, contratos ni PDF históricos. La migración `022_discovery.sql` se aplica por el mecanismo existente al iniciar el backend. Durante el desarrollo se ejecutó únicamente sobre PGlite temporal.

## Persistencia y permisos

- Cada entrevista conserva el snapshot y versión de su plantilla publicada. Publicar genera otra versión, sin modificar entrevistas previas.
- Guardar requiere `revision` actual. Una actualización concurrente responde 409. Cada guardado conserva una revisión inmutable.
- Desactivar respuestas dependientes exige confirmación; se conservan fuera del alcance activo. Cambiar la respuesta citada por un requisito confirmado lo devuelve a propuesta y exige revisarlo.
- Administrador: entrevistas, aprobación, plantillas y configuración de estimación. Subadministrador: entrevistas asignadas; las que crea quedan asignadas a sí mismo. Cliente: envío explícito y lectura de su proyección autorizada.
- El envío del cliente respeta la política de verificación vigente, exige consentimiento y fija `templateVersion`. La creación es idempotente por usuario y clave UUID.
- Historial, publicaciones, aprobaciones y revisiones de IA rechazan UPDATE/DELETE mediante triggers. El alcance aprobado no se edita; se prepara otra entrevista.
- Clonar reutiliza solo la plantilla. No copia cliente, nombres, respuestas, requisitos, notas ni condiciones o precios del proyecto anterior.

## API

Prefijo `/api`:

| Ruta | Uso |
| --- | --- |
| GET `/discovery/templates` | Últimas versiones públicas sin preguntas internas |
| POST `/discovery/dictate` | Dictado público consentido: plantilla publicada exacta y pregunta pública |
| POST `/account/discovery-interviews` | Envío explícito: templateId, templateVersion, title, answers, consent:true, idempotencyKey |
| GET `/account/discovery-interviews` y `/:id` | Entrevistas del cliente, proyección segura |
| GET/POST `/team/discovery-interviews` | Lista / creación de entrevista |
| GET `/team/discovery-interviews/templates` | Plantillas completas para el equipo |
| GET `/team/discovery-interviews/assignees` | Directorio de subadministradores activos, exclusivo de administrador |
| GET/PATCH `/team/discovery-interviews/:id` | Detalle / autosave con revision y document |
| POST `/:id/clone`, POST `/:id/approve` | Nueva entrevista vacía / aprobación de administrador |
| GET `/:id/versions`, GET `/:id/versions/:revision` | Historial |
| GET `/:id/analysis`, POST `/:id/analyze` | Historial / sugerencias de IA |
| POST `/:id/suggestions/:suggestionId/review` | Aceptar, editar o rechazar con runId y revision |
| POST `/:id/dictate` | Audio transitorio para pregunta activa de texto |
| GET `/:id/export` | Exportación según audiencia |
| GET/POST `/admin/discovery-templates` | Borradores versionados |
| POST `/admin/discovery-templates/:id/publish` | Nueva publicación |
| GET/PATCH `/admin/discovery-pricing` | Configuración de esfuerzo y precio |

Las rutas abreviadas `/:id/...` pertenecen a `/team/discovery-interviews`. El cliente tiene solo exportación comercial bajo `/account/discovery-interviews/:id/export`.

Exportación: `format=json|md|pdf|csv`, `kind=commercial|requirements|blueprint|backlog|codex|figma`, `audience=internal|client`. CSV se limita a requisitos y backlog. JSON incluye datos del entregable y snapshot de origen. Audiencia cliente permite únicamente propuesta comercial. No existen enlaces anónimos a entrevistas.

## Privacidad, IA y dictado

El servidor construye proyecciones explícitas: excluye notas privadas, preguntas internas, evidencia privada, tarifas, costos internos, margen e historial de IA. El precio comercial aparece después de aprobación. Ocultar paneles visualmente no es la barrera de acceso.

La IA reutiliza Groq ya configurable; este trabajo no activa ni contrata servicios. Exige consentimiento con política `nexi-discovery-2026-11-28`. Se valida JSON, se rechaza evidencia inexistente y se limita tamaño, tiempo y cuota. No envía notas privadas ni preguntas sensibles. Aceptar una sugerencia crea una propuesta, nunca una confirmación automática ni cambios de precio. Si está desactivada, la entrevista y validación determinista funcionan.

El dictado de equipo exige sesión, entrevista autorizada y pregunta activa. El dictado público exige origen permitido y pregunta de texto publicada en la versión indicada, visible para cliente. Ambos requieren consentimiento y audio válido, sin guardar respuestas durante la transcripción. Usa cuotas existentes y borra el buffer; no persiste grabaciones. Requiere que el servicio de audio ya esté configurado y activado.

## Pruebas y revisión visual

En `D:\TUKNEX\backend`:

```powershell
npm run test:discovery
```

La prueba bloquea dotenv, elimina conexiones reales del entorno, crea PGlite temporal, usa identidades ficticias y simula el proveedor. Comprueba permisos, idempotencia, versión de plantilla, conflictos, privacidad, historial, invalidación de requisitos, revisión de IA, aprobación, documentos y ausencia de cambios en solicitudes históricas. Solo elimina su propia carpeta temporal validada.

Para revisión visual en backend:

```powershell
$env:NEXI_PREVIEW_ORIGIN = 'http://127.0.0.1:3012'
npm run preview:discovery
```

URL QA: `http://127.0.0.1:4012`. Cuentas ficticias: `admin-discovery@example.test`, `client-discovery@example.test`, `analyst-discovery@example.test`. Contraseña compartida exclusivamente para esa instancia temporal: `Local-Discovery-QA-2026!`. No usar en producción. Ctrl+C cierra y elimina su carpeta temporal. El script no carga `.env` y bloquea servicios externos.

En otra consola, `D:\TUKNEX\frontend`:

```powershell
$env:NEXT_PUBLIC_API_URL = 'http://127.0.0.1:4012'
npx next dev --hostname 127.0.0.1 --port 3012
```

## Límites explícitos

- Adjuntos internos: PDF, PNG y JPG de hasta 2 MB, máximo 10 por entrevista, solo para administrador o analista asignado. No se exponen al cliente ni se analizan con IA. Se valida tipo, firma y extensión; no se ofrece análisis antivirus ni extracción de texto.
- Cliente: borrador local hasta envío. La edición profesional posterior ocurre con el equipo; no hay guardado remoto silencioso del borrador público.
- Los documentos técnicos son propuestas revisables basadas en respuestas, sin inventar arquitectura o compromisos. Los incompletos se identifican como preliminares.
- Listas e historial devuelven hasta 100 registros; se necesita paginación para mayor volumen.
- La aprobación de descubrimiento es independiente de la aceptación contractual y facturación existentes. No crea contratos ni cobra automáticamente.
- No se desplegó a producción ni se alteraron datos reales.


## Evidencia final local

- `npm run build`: correcto.
- `node scripts/test-discovery.mjs`: 125 comprobaciones; 2 análisis y 1 transcripción simulados; red externa bloqueada.
- `node --test scripts/test-discovery-domain.mjs`: 22 casos correctos, incluyendo CALDER’S CORE, privacidad comercial, módulos inactivos y alcance futuro.
- Regresión `node scripts/test-nexi-reports.mjs`: 62 comprobaciones, sin proveedores o correos reales.
- Regresión `node scripts/test-project-documents.mjs`: 423 comprobaciones sobre permisos, versiones, originales inmutables y expedientes.

Las comprobaciones HTTP usan PGlite. La nueva carrera de inserción de plantilla se cubre simulando que otra transacción ganó el INSERT, sin afirmar que se ejecutó una prueba concurrente sobre PostgreSQL real.


## Evidencias internas

La migración aditiva `023_discovery_evidence.sql` almacena bytes, nombre normalizado, MIME, hash SHA-256, pregunta, autor y revisión de origen. Las filas son inmutables y no se borran desde la interfaz. Descargar siempre usa attachment, no-store, nosniff y CSP sandbox; no hay visualización HTML ni enlace público.

- GET `/api/team/discovery-interviews/:id/evidence`: metadatos de los archivos autorizados.
- POST misma ruta, multipart `file`, `questionId`, `revision`: adjunta PDF/PNG/JPG válido. La pregunta debe estar activa y ser de tipo file. No cambia el documento ni su revisión, evitando sobrescribir el autosave.
- GET `/:id/evidence/:evidenceId/file`: descarga solo si el usuario tiene acceso actual a la entrevista.
- Respuesta: `{id,questionId,name,mime,size,sha256,sourceRevision,createdAt,status:'stored'}`.

Se rechaza una revisión obsoleta y cualquier nueva carga después de aprobar el alcance. Repetir los mismos bytes en la misma pregunta devuelve la evidencia existente y no consume otro cupo. La aprobación conserva el historial; no elimina archivos ni sus vínculos de origen. Las grabaciones de dictado siguen siendo transitorias y no usan este almacenamiento.

Prueba selectiva: `npm run test:discovery-evidence`. Usa únicamente PGlite temporal y bloquea llamadas externas.

Validación de evidencias: `npm run test:discovery-evidence` terminó correctamente: build + 66 comprobaciones, PGlite temporal, cero proveedores llamados y red externa bloqueada. Incluye permisos, CSRF, formato/MIME/firma, 2 MB, 10 archivos, repetición idempotente, descarga segura, hash, historial inmutable, congelación tras aprobación y exclusión del cliente incluso si una plantilla configura el campo como visible para ambos.

## Referencia rápida aceptada antes de la entrevista

Migración `024_discovery_quick_estimate.sql`: añade `discovery_interviews.quick_estimate` nullable. El snapshot conserva las opciones mínimas de cálculo, min/max, moneda, etiqueta, fecha del servidor, usuario que aceptó, consentimiento y versión de política. Un trigger impide cambiarlo después de insertar la entrevista. Los registros anteriores y la ruta guiada independiente reciben null.

El POST `/api/account/discovery-interviews` admite opcionalmente:

```json
{
  "quickEstimate": {
    "input": {
      "projectType": "landing",
      "features": ["information", "whatsapp", "contact"],
      "design": "essential",
      "timeline": "flexible",
      "hasOtherFunctions": false
    },
    "acknowledgedRange": {"min": 200, "max": 240}
  }
}
```

Los importes del ejemplo no sustituyen la consulta actual a `/api/public/estimate`. La aceptación recalcula con `estimateQuote`, las mismas opciones mínimas y la configuración vigente de facturación. La fila de configuración queda bloqueada en lectura hasta confirmar la transacción para evitar que un cambio de tarifa se intercale con el guardado.

Solo se aceptan landing, web de negocio o catálogo simples, diseño esencial, plazo flexible e información básica; catálogo corresponde al tipo catálogo y los adicionales admitidos son WhatsApp, contacto y galería. Una selección que active revisión manual no se convierte en paquete cerrado. El servidor deriva y coteja solution.types, solution.modules, web.commerce y web.content con esas opciones, conservando los demás textos del cliente.

Los envelopes de entrevista para el cliente autorizado y el equipo incluyen:

```ts
quickEstimate: {
  min: number;
  max: number;
  currency: 'PEN';
  label: string;
  acceptedAt: string; // ISO, fecha del servidor
} | null
```

La proyección no incluye tarifas internas ni margen. Guardar o editar la entrevista conserva la referencia original. Clonar empieza sin la aceptación de otro proyecto. El consentimiento y la clave de idempotencia pertenecen a la misma transacción: repetir exactamente una solicitud ya guardada devuelve su snapshot original aunque las tarifas hayan cambiado.

Respuestas de conflicto del POST cliente:

- `QUICK_ESTIMATE_CHANGED` (409): se entrega `quickEstimate` con min/max/currency/label actuales, sin acceptedAt. Se necesita revisar y aceptar de nuevo.
- `QUICK_ESTIMATE_SCOPE_CHANGED` (409): las respuestas declaradas contradicen las opciones del cálculo.
- `QUICK_ESTIMATE_UNAVAILABLE` (409 para cálculo que requiere revisión; 400 para plantilla incompatible): continuar mediante entrevista guiada.

La aceptación registra interés preliminar. La revisión de requisitos y la cotización formal siguen siendo pasos posteriores. No se añadieron ni modificaron operaciones de archivado, contratos o aprobación comercial.

Prueba focalizada: `npm run test:discovery-quick-estimate`. Usa base temporal, bloquea red externa y comprueba equivalencia con el calculador público, precios cambiantes, idempotencia, privacidad y snapshots inmutables.
