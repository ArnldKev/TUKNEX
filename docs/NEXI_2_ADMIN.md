# NEXI 2.0: interfaz de entrevistas

## Diagnóstico y decisiones

Auditoría previa: frontend Next.js 15 / React 19 con exportación estática, API Nest independiente y sesiones autenticadas. Se conservaron el cotizador web anterior, el sistema de cuentas, las solicitudes históricas y los documentos existentes. La ampliación usa el modelo compartido `src/lib/discovery`, sin copiar reglas de negocio a los componentes.

| Antes | Ahora | Motivo |
| --- | --- | --- |
| Cotizador público orientado a una solicitud general | Entrevista privada versionada en `/admin/entrevistas` y `/equipo/entrevistas` | Documentar procesos y decisiones sin exponer información interna |
| Sin una mesa de entrevistas | Dashboard con búsqueda, estados, completitud y plantillas | Retomar proyectos y localizar pendientes |
| Respuestas y sugerencias sin un editor de requerimientos profundo | Requerimientos con actor, flujos, reglas, fuentes y aceptación | Construir y comprobar el alcance |
| Pantallas privadas funcionales con estilos compartidos | Interfaz NEXI con etapas, preguntas y contexto | Conservar identidad TUKNEX y mejorar la lectura |

Se reutilizan `AccountShell`, `RoleGate`, `RecordList`, `RecordDetail`, el modal accesible existente, `billingRequest` y `AudioCapture`. Los tokens privados se heredan de `--tk-*`. El renderer compartido consume `--ds-*`, definidos por cada experiencia pública o privada. No se instaló una biblioteca adicional.

## Funcionalidad implementada

- Creación desde versiones publicadas de plantillas. La entrevista conserva su cuestionario original.
- Etapas adaptativas, tarjetas, opciones, números, dinero, fecha, texto, listas, ordenamiento por botones, tablas, permisos y filas repetibles. El tipo rango usa un número con límites, conservando un valor inicialmente pendiente.
- Estado explícito por respuesta: confirmado, propuesto, IA, pendiente, no aplica, excluido y futuro. Modificar dependencias pide confirmar la desactivación de respuestas; no las elimina.
- Guardado privado automático tras 900 ms sin cambios. Peticiones serializadas, revisión optimista, protección de respuestas tardías y conservación de ediciones realizadas durante un guardado. Los errores permiten reintentar, descargar el documento local o recargar el servidor.
- Los enlaces de navegación esperan el guardado. El navegador avisa al abandonar una página con cambios pendientes. Conviene esperar la indicación Guardado antes de cerrar la aplicación; no se conserva una segunda copia privada con datos personales en almacenamiento local.
- Notas internas y clasificación de módulos. Modo presentación con foco contenido, sin notas, costos, paneles de gestión ni preguntas internas.
- Editor de RF, RNF, RN, HU, CU y RSK, con selección de fuentes, flujos y criterios de aceptación. Candidatos derivados de respuestas confirmadas requieren revisión.
- Validación y completitud calculadas por el motor, por módulo y general. El servidor comprueba nuevamente la aprobación; una versión aprobada queda inmutable.
- Partidas por horas, importe fijo, módulo o paquete; horas mínimas/máximas, tarifa comercial e interna, complejidad justificada, escenarios, recurrencia y condiciones. Los importes incompletos se identifican como pendientes/subtotales.
- Tarifas iniciales administrables para nuevas entrevistas, sin reprecificar documentos existentes.
- Editor de plantillas, preguntas, ayudas, ejemplos, opciones, columnas, visibilidad, obligatoriedad, dependencias y módulos. Guardado de borrador y publicación separadas.
- Copiloto con consentimiento explícito y revisión de sugerencias: aceptar, editar o rechazar. La aceptación conserva un estado propuesto; no aprueba automáticamente.
- Historial de revisiones consultable y descargable. Duplicación de estructura sin respuestas ni identidad de otro cliente.
- Exportación PDF, Markdown y JSON para los seis entregables; CSV disponible para requerimientos y backlog.
- Evidencia privada por preguntas de tipo archivo: adjuntar, listar y descargar PDF, PNG y JPG (2 MB por archivo, 10 por entrevista). El servidor verifica permisos, contenido y revisión. Los archivos conservan su origen y las referencias manuales permanecen editables. No hay carga en el recorrido público ni archivos en presentación.
- Dictado por campo con consentimiento visible, audio solo en memoria, límite heredado de 60 segundos/4 MB, cancelación al cambiar contexto, ocultar la pestaña o desmontar. Conserva el texto escrito mientras llega la transcripción. En público solo transmite audio e identificadores de la pregunta al solicitar el dictado, sin crear un borrador remoto.

## Archivos principales

- `frontend/src/components/discovery/discovery-workspace.tsx`: dashboard y creación.
- `frontend/src/components/discovery/interview-editor.tsx`: entrevista, presentación y validación.
- `frontend/src/components/discovery/question-field.tsx` y `.css`: renderer compartido.
- `frontend/src/components/discovery/use-discovery-autosave.ts`: guardado serializado.
- `frontend/src/components/discovery/requirements-panel.tsx`, `estimate-panel.tsx`, `templates-manager.tsx`, `discovery-pricing.tsx`: editores.
- `frontend/src/components/discovery/discovery-outputs.tsx`: documentos, revisiones e IA.
- `frontend/src/components/discovery/discovery-dictation.tsx`: micrófono con ciclo de vida controlado.
- `frontend/src/components/discovery/discovery-evidence.tsx`: adjuntos privados, lista, descarga y asociación a pregunta/revisión.
- `frontend/src/lib/discovery-api.ts`: cliente de la API administrativa.
- `frontend/src/components/auth/account-shell.tsx`: accesos a Entrevistas NEXI y Mis ideas; enlace del equipo al cotizador web conservado en `/cotizar/web`.

## Verificación y límites

Verificación final del 29-11-2026: `npm run typecheck` terminó con código 0. ESLint dirigido a `src/components/discovery`, `src/lib/discovery-api.ts`, las rutas administrativas/equipo y `account-shell.tsx` terminó con código 0. Estas comprobaciones incluyen dictado público, CSV, asignación y protección al navegar. Las pruebas de dominio/API y la verificación de navegador se ejecutan y documentan por separado; este documento no atribuye a esta interfaz pruebas de hardware físico.

Los adjuntos binarios se cargan únicamente desde entrevistas autenticadas del equipo. No se incluyen en la proyección cliente ni se adjuntan automáticamente a documentos comerciales. El editor configura como internas las preguntas al seleccionar el tipo archivo; entrevistas anteriores conservan su versión. La retención es inmutable en este incremento, sin botón para eliminar archivos. No se permite adjuntar a un alcance aprobado; sí descargar evidencia existente. No se presenta la validación de formato como un análisis antivirus. El dictado permite volver a grabar o corregir el texto, sin botón dedicado para deshacer una transcripción. No se han verificado micrófono ni teclado de pantalla en un teléfono físico. La revisión de IA depende del proveedor configurado y conserva un flujo manual cuando falla.

Los registros administrativos se limitan a los últimos 100 por la API actual. La sección Validación permite a un administrador vincular una cuenta cliente activa mediante el directorio limitado a 50 resultados y asignar un colaborador activo (hasta 200). La confirmación muestra la identidad seleccionada y el acceso que obtiene; una vinculación existente no cambia de titular. Reasignar retira el acceso al anterior colaborador. El servidor verifica estas reglas. Los módulos no generan cuentas, contratos ni envíos de correo por sí mismos. No se realizaron despliegues, cambios de variables de producción ni escrituras de clientes reales como parte de esta implementación.



## Ampliación de evidencia — 02-12-2026

El guardado del archivo es independiente de la revisión del documento: primero se guarda la entrevista y después se carga con su revisión vigente. El archivo queda asociado de forma durable a la pregunta; el formulario registra también su referencia interna. Si falla el guardado posterior de respuestas, el adjunto continúa en la lista y puede recuperarse sin repetir la carga. Un reintento del mismo contenido en la misma pregunta devuelve el archivo existente. ESLint final de todos los componentes discovery, API, referencia web, acceso y rutas modificadas terminó con código 0. La comprobación específica posterior del manejo de conflictos de evidencia también terminó con código 0. El intento aislado de TypeScript con un límite de 512 MB agotó el heap, sin diagnósticos de tipos; la compilación de entrega valida los tipos con la memoria adecuada y se registra en el informe final. La verificación de navegador posterior a esta ampliación se registra por separado.



