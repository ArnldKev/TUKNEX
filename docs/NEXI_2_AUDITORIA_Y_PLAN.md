# NEXI 2.0 — Auditoría y plan de implementación

Fecha: 2026-11-28. Repositorio: D:\TUKNEX. Rama de trabajo: codex/gestion-usuarios.

## Diagnóstico previo a cambios

La aplicación existente usa Next.js 15/React 19 con exportación estática y un backend NestJS 11 con PostgreSQL; PGlite permite pruebas aisladas. La autenticación, los roles administrador/subadministrador/cliente, las asignaciones de equipo, la auditoría, las migraciones transaccionales y los documentos PDF son reutilizables. El frontend tiene shells públicos y privados, navegación móvil, controles de acceso y componentes de formularios.

El cotizador actual funciona con seis pasos y un conjunto fijo de características web. Su modelo versionado ya conserva cambios y procedencia de sugerencias, pero no representa entrevistas empresariales adaptativas, plantillas publicables, respuestas pendientes, decisiones sobre módulos ni estimaciones internas configurables. La ampliación requiere un dominio nuevo y aditivo; no se reemplazarán los esquemas históricos de cotizaciones, contratos ni solicitudes.

La experiencia pública conservará el avance local hasta el envío explícito. La entrevista privada sí tendrá autoguardado autorizado. Las claves de proveedores permanecerán en el backend. Las proyecciones públicas y de presentación excluirán notas internas, tarifas, costes y márgenes en el servidor. El porcentaje de completitud y los bloqueos de aprobación serán deterministas; la IA solo propondrá contenido pendiente de revisión.

## Fases y entregables

1. Auditoría de arquitectura, flujos, seguridad y UX (este diagnóstico y documentos de dominio/admin/backend).
2. Modelo versionado, catálogo de módulos y preguntas, condiciones, conservación de respuestas inactivas, trazabilidad y prueba CALDER'S CORE.
3. Guía pública orientada a objetivos y entrevista profesional con progreso, pendientes, historial, plantillas y autoguardado.
4. Copiloto IA con esquema validado, revisión humana, límites y comportamiento útil sin proveedor disponible.
5. Estimación configurable con horas, tarifas, contingencia, margen, descuento, impuestos y costes recurrentes separados; sin tarifas inventadas.
6. Documentos comercial, requisitos, propuesta técnica, backlog, prompt Codex y brief Figma, con fuentes y estado de validación.
7. Integración de paneles administrativos, permisos, protección de datos, accesibilidad y adaptación móvil.
8. Pruebas de dominio, integración y recorrido en navegador; preparación de despliegue y registro explícito de limitaciones.

## Decisiones de integración

- Motor compartido por backend y frontend con paridad comprobable.
- La entrevista fija una copia de su plantilla publicada; las ediciones posteriores no alteran entrevistas históricas.
- Las respuestas desactivadas por una condición se conservan como historial, pero quedan fuera del alcance activo.
- Las sugerencias de IA, supuestos y propuestas se distinguen de las respuestas confirmadas por el cliente.
- El backend valida revisión optimista, propiedad/asignación, aprobaciones y exportaciones.
- Las cotizaciones existentes conservan su recorrido y lectura; el nuevo descubrimiento será la entrada principal en /cotizar.
- No se ejecutarán migraciones en producción, envíos reales ni despliegues automáticos durante esta implementación.

## Validación prevista

Casos de activación y desactivación de preguntas; pendiente no equivale a no; conservación y restauración de respuestas; plantillas fijadas; cálculo y redondeo monetario; privacidad de proyecciones; permisos de cliente/equipo/admin; revisiones concurrentes; aprobación bloqueada por información crítica; fallo de IA; fixture de fabricación de calzado; pantallas estrechas, teclado y textos largos. Los resultados reales se documentarán al finalizar, sin confundir pruebas previstas con ejecutadas.
