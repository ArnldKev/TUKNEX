# NEXI 2.0: auditoría y decisiones del dominio

Fecha de verificación: 29 de noviembre de 2026. Repositorio principal: `D:\TUKNEX`.

## Diagnóstico previo a editar

Se leyó el documento completo del encargo y se revisaron `frontend/src/lib/quote`, su espejo `backend/src/domain/quote`, precios y contratos de solicitudes/borradores. El flujo existente tiene un formulario de seis etapas, catálogo fijo de funcionalidades, estimaciones básicas y proyectos v2 con revisiones, historial y origen por campo. La integración de IA ya valida JSON y vincula sugerencias con revisión y evidencia.

Se conserva esa funcionalidad y su contrato histórico. No se convirtió una solicitud antigua al nuevo modelo ni se alteraron sus importes. El nuevo dominio está separado en `discovery` y no accede por sí mismo a base de datos, red, credenciales ni archivos de clientes. La API controla autorización, revisiones y persistencia por separado.

Las carencias principales eran preguntas operativas insuficientes, ausencia de estados pendientes explícitos, falta de plantillas fijadas por entrevista, trazabilidad profesional y costos por esfuerzo. Los datos del cotizador antiguo no bastan para afirmar reglas de inventario, fabricación, destajo o crédito.

## Archivos y responsabilidades

- `schema.ts`: contratos Zod estrictos para preguntas, respuestas, plantillas, requerimientos, partidas e entrevista.
- `catalog.ts`: 125 preguntas; 12 dominios empresariales más contexto y calidad. Cuatro plantillas: general, producción, servicios y comercio. No incluyen respuestas de clientes.
- `engine.ts`: activación, impacto de cambios, completitud ponderada, candidatos trazables, estimación y proyección pública.
- `documents.ts`: propuesta comercial, especificación, blueprint, backlog, prompt Codex y brief Figma, con datos estructurados y Markdown; CSV en especificación y backlog.
- `fixtures.ts`: caso sintético CALDER'S CORE, optativo y exclusivamente para pruebas. No se usa como catálogo público ni se inserta automáticamente.
- `index.ts`: contrato compartido consumido por API e interfaz; el fixture no se exporta en este índice público.
- `backend/scripts/test-discovery-domain.mjs`: pruebas significativas de reglas y privacidad.

Cada archivo del dominio tiene un espejo idéntico en `frontend/src/lib/discovery`. La prueba compara los archivos byte a byte. Una modificación del contrato debe actualizar ambos.

## Contratos y decisiones

`DiscoveryInterview` contiene `schemaVersion: 1`, una copia completa de la plantilla, respuestas, requerimientos, notas internas, estimación, disposición de módulos y estado. Identificadores de entrevista, título, cliente, responsable, versión persistida y fechas pertenecen al sobre de la API.

Las plantillas tienen identificador y versión; la entrevista conserva su copia. Se rechazan preguntas duplicadas, dependencias desconocidas, dependencias cíclicas y referencias de requerimientos fuera de la plantilla. Cambiar el catálogo no reescribe entrevistas previas.

Las respuestas distinguen confirmado, propuesta administrativa, sugerencia IA, pendiente, no aplica, excluido y futuro. El origen es independiente del estado: cliente, administrador, IA, importación o voz. La evidencia es una lista de referencias, no un permiso para ejecutar texto ni descargar recursos.

Las condiciones usan identificadores de preguntas y operadores `equals`, `not_equals`, `includes` y `answered`. Solo respuestas confirmadas o propuestas con contenido pueden activar dependencias. Una respuesta pendiente no se interpreta como `false`, tampoco confirma alcance. Las preguntas y sus opciones se encuentran en datos, no en componentes React.

La selección de módulos controla el cuestionario. La elección de fabricación abre producción; los tipos web y punto de venta abren sus preguntas iniciales. Las dependencias recomendadas no agregan módulos al alcance sin decisión. Una exclusión o versión futura explícita se conserva como tal.

Los cambios se previsualizan: `previewAnswerChange` informa respuestas que pasarán a estar inactivas. Estas respuestas permanecen guardadas. Los requerimientos que dependen de fuentes inactivas o no confirmadas no pertenecen al alcance vigente. Cambiar valor o estado de una fuente vuelve a propuesta cualquier requerimiento confirmado que la cite. La API aplica esa invalidación también en el servidor.

La completitud usa pesos 1, 2 y 3 para importancia normal, importante y crítica, tanto globalmente como por módulo. Una lista vacía, filas vacías o valores con tipo inválido no completan una decisión. La ausencia explícita de asistencia desactiva sus reglas y no genera un requerimiento afirmativo de asistencia.

La aprobación exige decisiones obligatorias resueltas, dependencias revisadas, requerimientos activos confirmados con descripción, actor cuando corresponde y criterios de aceptación, y partidas configuradas. La confirmación de respuestas no aprueba automáticamente sus candidatos. Los estados calculados se separan de la operación administrativa de aprobación y de la inmutabilidad que aplica la API.

## Público y privado

El catálogo público ofrece como máximo 39 preguntas potenciales; cada selección activa solo las pertinentes. Las tablas técnicas, reglas detalladas, controles internos y excepciones permanecen en la entrevista profesional. La proyección filtra también preguntas que dependen de preguntas privadas.

`publicDiscoveryProjection` utiliza una lista explícita de campos permitidos. No expone notas, evidencia privada, tarifas, costos internos, factores ni márgenes. Solo publica importes comerciales cuando el alcance y la estimación están aprobados.

La propuesta comercial usa esa proyección, incluso si una plantilla personalizada convierte en interno un campo normalmente público. Los documentos internos se generan por una ruta distinta. No debe entregarse `DiscoveryInterview` directamente a una cuenta cliente.

## Estimación

No se precargan tarifas ni horas. Las partidas permiten horas o precio fijo/módulo/paquete, complejidad justificada, categoría de trabajo y escenarios básico/recomendado/avanzado. Los costos únicos, mensuales y anuales se calculan por separado.

La fórmula documentada es:

`base × (1 + contingencia) ÷ (1 − margen) × (1 − descuento) × (1 + impuesto)`

El margen es margen sobre el precio, no un recargo. Todos los porcentajes se expresan como fracciones en el cálculo. La moneda predeterminada es PEN, configurable. Los totales se redondean a dos decimales; las partidas sin horas/tarifa no se consideran configuradas. El costo interno desconocido es `null`, nunca un costo cero asumido. Los totales calculados con partidas pendientes son parciales y no se pueden aprobar.

La estimación no fija por sí sola fechas contractuales, condiciones de soporte ni pagos: esos textos requieren revisión administrativa. Las partidas vinculadas a requerimientos inactivos o no confirmados quedan fuera del cálculo y bloquean la aprobación hasta revisar la estimación.

## Documentos y alcance real

Los seis documentos distinguen preliminar/aprobado e incluyen versión de plantilla y fuentes. El prompt de Codex pide análisis preliminar mientras falten decisiones o aprobaciones; únicamente ordena implementación cuando el alcance es aprobable y está aprobado. Los CSV escapan contenido que podría interpretarse como fórmula.

Los documentos no sustituyen el trabajo de un analista. Los candidatos deterministas organizan respuestas como propuestas; no inventan actores, reglas ni criterios. El blueprint y backlog organizan las operaciones y datos confirmados y señalan arquitectura, relaciones, tareas y esfuerzos pendientes. La IA puede proponer contenido estructurado mediante el servicio separado, pero necesita revisión humana.

El tipo `file` del dominio representa referencias de evidencia. Las cuatro plantillas incluyen `quality.evidence`, una pregunta interna, opcional y sin generación automática de requerimientos, en la etapa de validación. La carga y descarga de archivos privados corresponde al almacenamiento y API de evidencia del backend, con autorización por entrevista y pregunta; el dominio no guarda binarios ni realiza análisis antivirus. Las referencias y los archivos internos no se incorporan a documentos comerciales. La documentación y verificación de esos endpoints corresponde a la capa backend.

## Validación ejecutada

Compilación backend completa exitosa tras integrar los contratos y documentos. Última ejecución de dominio contra fuentes: **22 pruebas, 22 aprobadas**, sin escribir `dist` ni acceder a una base real:

```powershell
cd D:\TUKNEX\backend
$env:NEXI_DOMAIN_SOURCE='1'
node --import tsx --test scripts/test-discovery-domain.mjs
Remove-Item Env:NEXI_DOMAIN_SOURCE
```

También pueden ejecutarse contra un build ya compilado:

```powershell
npm run build
node --test scripts/test-discovery-domain.mjs
```

La cobertura incluye fabricación y servicios, crédito, destajo, no asistencia, pendientes, inactivación sin borrar, versiones fijadas, ciclos, contenido vacío, rangos y tablas, prefijos RF/RNF, costos por componentes, aprobación, privacidad pública y comercial, seis documentos, CSV seguro, invalidación de fuentes y plantillas sin datos predeterminados.

CALDER'S CORE verifica preguntas específicas de unidades y docenas surtidas, materiales, etapas, calidad, correcciones, tarifas y pago semanal, crédito y adelantos, costos indirectos y permisos. Las decisiones desconocidas permanecen pendientes y bloquean aprobación. Ninguna respuesta pendiente del caso se presenta como una regla confirmada de la empresa real.

Las pruebas HTTP, permisos, persistencia, PDF, UI y accesibilidad se documentan en la verificación general del proyecto. Esta nota no declara que esas capas estén cubiertas por las pruebas puras de dominio. No se ejecutó ninguna migración sobre producción ni se desplegó el proyecto.

## Revisión independiente posterior

Se reprodujeron y corrigieron dos errores de semántica de alcance: un requerimiento confirmado de un módulo no activado podía aparecer en la propuesta por citar una respuesta de contexto; un requerimiento confirmado con prioridad futura podía incluirse en el precio y alcance vigente. Ahora el primero bloquea aprobación hasta activar o excluir expresamente ese alcance, y el segundo permanece en planificación sin incorporarse al contrato ni al precio. Se añadieron pruebas de regresión. El editor también rechaza valores de opción e identificadores de columna duplicados.

Se revisaron las rutas de aprobación, snapshots, exportación y revisión de IA del backend. Una carrera en el primer guardado de plantillas nuevas entre administradores fue reportada y corregida en el servicio: una inserción concurrente ya no sobrescribe un borrador ajeno. La verificación de integración de ese cambio corresponde a la suite backend.
