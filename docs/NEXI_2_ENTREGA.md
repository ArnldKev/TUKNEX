# NEXI 2.0 en TUKNEX

NEXI convierte el primer contacto en una entrevista de descubrimiento. El cliente explica sus objetivos en lenguaje cotidiano y revisa sus respuestas antes de enviar la idea. El equipo completa el alcance, relaciona requisitos con las respuestas de origen y prepara una estimación con sus propias tarifas.

| Vista | Ruta |
| --- | --- |
| Descubrimiento para clientes | `/cotizar` |
| Cotizador web visual | `/cotizar/web` |
| Ideas enviadas del cliente | `/mi-cuenta/ideas` |
| Entrevistas del administrador | `/admin/entrevistas` |
| Entrevistas asignadas al colaborador | `/equipo/entrevistas` |

## Probar en local

Sigue las instrucciones de `NEXI_2_API_Y_PRUEBAS.md` para levantar una base temporal y entrar con cuentas ficticias. La prueba de fabricación permite explorar modelos y tallas, stock, composición de docenas, etapas, destajo semanal, pagos parciales y rentabilidad. La plantilla general también orienta webs, comercio y servicios.

El catálogo incorpora cuatro plantillas, 125 preguntas profesionales y un subconjunto público de hasta 39 preguntas posibles. El recorrido muestra el subconjunto que corresponde a las decisiones del cliente. El avance queda en la pestaña hasta enviar con una cuenta de cliente verificada. Las respuestas que dejan de aplicar se conservan para su revisión posterior. Para webs simples con funciones compatibles, el cliente puede pedir una referencia en soles basada en el cotizador actual. Para tiendas y sistemas a medida, la estimación se prepara en la entrevista.

En Entrevistas NEXI puedes completar notas, reglas, roles, criterios de aceptación, revisión con IA, horas y tarifas. El sistema señala los pendientes que impiden aprobar. Los seis entregables incluyen propuesta comercial, requisitos, propuesta técnica, backlog, prompt para Codex y brief para Figma. Se exportan en PDF, Markdown y JSON. Requisitos y backlog también admiten CSV.

## Preparar publicación

1. Revisa estos cambios y conserva el mismo commit para Render y Netlify. Ejecuta `npm run test:discovery` en backend y `npm test`, `npm run typecheck` y `npm run lint` en frontend.
2. Publica primero el backend en el servicio Render existente con los comandos de `deploy/RENDER_NETLIFY.md`. Las migraciones `022_discovery.sql`, `023_discovery_evidence.sql` y `024_discovery_quick_estimate.sql` preparan descubrimiento, evidencia y referencias de precio. El backend registra las plantillas al iniciar. Confirma que `/health` y `/api/discovery/templates` respondan antes de pasar al frontend.
3. Publica en Netlify el mismo commit, base `frontend`, comando `npm run build:release`, salida `out` y `NEXT_PUBLIC_API_URL=/`. La configuración existente envía `/api/*` a Render. Mantén los valores de producción de los servicios existentes.
4. Comprueba en el entorno publicado las rutas de la tabla, incluyendo un envío con cuenta de prueba, revisión administrativa y descarga de un documento. Si ya está configurado Groq, comprueba dictado con micrófono real y una consulta sintética de IA.

Se requiere revisión del administrador para fijar precio, plazo y alcance. El sistema de contratos y facturación sigue siendo un flujo independiente. El equipo puede registrar referencias y adjuntar evidencia privada en PDF, PNG o JPG. El límite es 2 MB por archivo y 10 por entrevista. Durante esta tarea solo se usó un entorno local y temporal.

## Validación ejecutada

La compilación `npm run build:release` terminó con código 0. Generó 46 páginas estáticas y se confirmó que las cinco rutas de la tabla están en `frontend/out`.

- Frontend. Suite de 239 pruebas públicas/producción y 13 de demostración, más las verificaciones del cotizador anterior. Prueba adicional de referencia web. Las comprobaciones confirman que esa llamada envía solo opciones del cálculo.
- Motor. 22 pruebas sobre preguntas condicionales, exclusiones, precios, trazabilidad, privacidad y el ejemplo de fabricación. Verificación adicional de que la pregunta de evidencia es interna y aparece en las cuatro plantillas.
- API. 125 comprobaciones con PGlite temporal, simulación de IA y audio y bloqueo de servicios externos. 66 comprobaciones adicionales de evidencia, incluidas cargas, permisos, límites, descarga y exclusión del archivo del documento comercial. Regresiones de informes NEXI y documentos de proyectos con 62 y 423 comprobaciones.
- Chromium. Flujo cliente con fabricación e inventario, recuperación local de respuestas y exclusión de campos sensibles, envío mediante cliente verificado, consulta en Mi cuenta y PDF comercial. Flujo administrador con idea recibida, autoguardado, historial, presentación y CSV. Comprobación de pantalla de 390 px sin desbordamiento horizontal.

Pendientes para una publicación real. Micrófono en un teléfono físico y pruebas contra los servicios publicados. El entorno de prueba local usó un proveedor simulado.

## Archivos principales

- `frontend/src/components/discovery/` contiene el cuestionario, la entrevista profesional, el panel de ideas y los editores. Las cuatro rutas se encuentran en `frontend/src/app/`.
- `backend/src/discovery/` contiene permisos, persistencia, IA, dictado, evidencias y exportación. `backend/src/domain/discovery/` y `frontend/src/lib/discovery/` comparten el modelo y las reglas.
- [Auditoría y plan](NEXI_2_AUDITORIA_Y_PLAN.md), [motor de preguntas](NEXI_2_DOMINIO.md), [panel administrativo](NEXI_2_ADMIN.md) y [API y pruebas](NEXI_2_API_Y_PRUEBAS.md).

## Estimación rápida y lectura

NEXI utiliza el tema Azul noche, texto Segoe UI de 18 px y un botón Letra grande que amplía la lectura a 22 px y guarda la preferencia en el navegador. La preferencia se comparte entre el recorrido público y el espacio de entrevistas y no modifica los datos del proyecto.

En `/cotizar`, el cliente puede obtener un rango antes de responder todo el cuestionario. Selecciona una página informativa, sitio empresarial o catálogo, y las funciones principales. La API calcula el rango con los precios actuales. Si el cliente solicita una entrevista, el servidor vuelve a validar el mismo rango, guarda el interés con autorización, y carga las funciones elegidas en la entrevista. Si un importe cambió, el cliente revisa una estimación nueva antes de confirmar. Para tiendas y sistemas a medida sigue disponible el recorrido guiado.

El equipo ve el rango inicial, la entrevista de alcance y la preparación de la cotización formal en el mismo proyecto de NEXI. Las preguntas se organizan por módulo y estado. La ayuda administrativa incluye ejemplos editables de contacto, reservas, inventario y producción. Una propuesta aplicada queda pendiente de validación, con confirmación previa si reemplaza una respuesta. Después de aprobar el alcance, puede descargarse la propuesta y abrirse el módulo de cotizaciones formales para registrarla y enviarla.

Verificación de esta mejora. TypeScript del frontend y lint de los componentes modificados aprobados. Pasaron 56 comprobaciones de estimación en la API, tres regresiones del calculador público y seis pruebas de ayuda visual. En Chromium, una página informativa con WhatsApp mostró S/ 200–240, se envió con una cuenta de prueba y el mismo rango apareció en Mis ideas y en la entrevista del administrador. Se verificó que la cotización siga pendiente de aprobación y que la ayuda de reservas pueda abrirse y descartarse sin reemplazar una respuesta. En 390 px, la letra grande llegó a 22 px y se conservó al recargar.
