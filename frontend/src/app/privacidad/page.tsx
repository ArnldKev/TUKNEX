import { PublicShell, PageIntro } from '@/components/experience/public-shell';

import { pageMetadata } from '@/lib/seo';
import './privacy-editorial.css';

export const metadata = pageMetadata('/privacidad');

const privacySections = [
  ['cuenta-y-proyectos', 'Cuenta y proyectos'],
  ['confirmar-contactos', 'Confirmación de contactos'],
  ['descubrimiento', 'Ideas y entrevistas'],
  ['avance', 'Avance en el cotizador'],
  ['estimacion-y-pdf', 'Estimación y PDF'],
  ['dictado', 'Dictado'],
  ['nexi', 'NEXI con IA'],
  ['informes', 'Informes de NEXI'],
  ['solicitudes', 'Solicitudes y mensajes'],
  ['registros-anteriores', 'Registros anteriores'],
  ['opiniones', 'Opiniones'],
  ['sesion-y-datos', 'Sesión y datos'],
] as const;

export default function PrivacyPage() {
  return <PublicShell>
    <div className="privacy-editorial">
      <PageIntro className="privacy-editorial-intro" eyebrow="TU CONFIANZA IMPORTA" title="Cómo usamos tus datos." text="Qué se conserva en tu navegador y qué compartes al usar las funciones de esta plataforma." />
      <section className="xp-container privacy-information" aria-label="Información sobre privacidad">
        <nav className="privacy-editorial-index" aria-labelledby="privacy-index-title">
          <p id="privacy-index-title">En esta página</p>
          <ul>
            {privacySections.map(([id, label]) => <li key={id}><a href={'#' + id}>{label}</a></li>)}
          </ul>
        </nav>
        <div className="privacy-editorial-body">
          <article id="cuenta-y-proyectos" tabIndex={-1}>
            <h2>Tu cuenta y tus proyectos</h2>
            <p>TUKNEX registra tu nombre, correo, móvil y DNI declarado para gestionar tu cuenta, tus solicitudes y los documentos del servicio. El DNI no se consulta contra una fuente oficial ni se presenta como una identidad verificada.</p>
          </article>
          <article id="confirmar-contactos" tabIndex={-1}>
            <h2>Confirmar tus contactos</h2>
            <p>Cuando el envío está habilitado, usamos proveedores de correo y SMS para enviarte códigos. Confirmar un código demuestra acceso a ese contacto. Al proveedor de correo se envía el correo de destino; al proveedor de SMS, el móvil. El DNI no se envía a esos servicios de verificación.</p>
          </article>
          <article id="descubrimiento" tabIndex={-1}>
            <h2>Descubrimiento de ideas y entrevistas NEXI</h2>
            <p>El recorrido de proyectos en Diseñar mi proyecto adapta sus preguntas a tus respuestas. Antes del envío, el avance permanece en la pestaña del navegador. La copia de recuperación caduca como máximo en 24 horas y excluye las preguntas marcadas como sensibles, como el nombre del negocio y los contactos, además del título de envío y su autorización. Los textos de otras respuestas sí se conservan y podrían contener datos personales si los incluyes. No escribas información confidencial en un equipo compartido.</p>
            <p>Al revisar tu idea, autorizar el envío y acceder con una cuenta de cliente verificada, guardamos las respuestas y la versión del cuestionario con tu cuenta. Puedes consultarlas en Mis ideas. El cálculo rápido de una web usa solo opciones del proyecto. Cuando solicitas la entrevista, guardamos la referencia que revisaste junto con tus elecciones y tu autorización. El equipo autorizado puede ampliar la entrevista, registrar notas internas, revisar requisitos y preparar documentos. Las entrevistas del equipo se guardan automáticamente y mantienen versiones de los cambios; las versiones aprobadas se conservan sin modificar. Las respuestas que dejan de aplicar a una elección permanecen en el historial, fuera del alcance activo.</p>
            <p>Las notas internas, tarifas, costes y márgenes no se incluyen en la vista del cliente. El equipo puede guardar archivos de evidencia en la entrevista de forma privada. El cliente y el modo presentación no tienen acceso a esos archivos. Las sugerencias opcionales de IA requieren una revisión del equipo y no confirman por sí mismas un alcance, precio ni contrato. Antes de solicitar IA o dictado se muestra su aviso específico; se puede trabajar sin estas funciones.</p>
            <p>La conservación de entrevistas enviadas y de sus versiones es distinta de la copia temporal del navegador. Su plazo está pendiente de definición por TUKNEX. Puedes consultar, corregir o solicitar la eliminación de tus datos mediante <a href="/contacto">Contacto</a>.</p>
          </article>
          <article id="avance" tabIndex={-1}>
            <h2>Tu avance en el cotizador</h2>
            <p>El recorrido actual conserva tu avance en esta pestaña hasta que decidas enviar una solicitud. Crea automáticamente una copia temporal en sessionStorage para recuperar las respuestas del proyecto, sus textos y decisiones al recargar. Cada copia caduca como máximo en 24 horas y pertenece a la sesión de esa pestaña, que termina al cerrarla.</p>
            <p>Esa copia excluye los campos de nombre personal, correo, teléfono, responsable de aprobación y consentimientos. Los textos del proyecto sí se incluyen y pueden contener datos personales si los escribes: no son anónimos. Evita información confidencial en equipos compartidos. Los contactos y consentimientos deben completarse de nuevo si recargas. Si el navegador impide la copia, puedes continuar en la página, pero la recuperación puede no estar disponible.</p>
            <p>Recorrer las preguntas no crea ni actualiza un borrador remoto público. Las funciones opcionales de dictado, NEXI y PDF que se describen a continuación sí transmiten datos cuando las solicitas.</p>
          </article>
          <article id="estimacion-y-pdf" tabIndex={-1}>
            <h2>Cálculo de la estimación y descarga de PDF</h2>
            <p>Para calcular la estimación se usan solo el tipo de proyecto, las funciones elegidas, el nivel de diseño, la prioridad del plazo y los rangos de productos y usuarios. Se indica también si escribiste otras funciones, sin enviar su contenido. El cálculo no envía tus contactos ni textos libres.</p>
            <p>Descargar una propuesta PDF es una acción manual distinta. Si preparas un PDF antes de enviar la solicitud, sus respuestas, incluidos los contactos que hayas completado, se envían al servidor para generar el documento. El cotizador muestra un aviso separado antes de esa descarga. Generar un PDF preliminar no envía una solicitud formal ni crea un contrato.</p>
          </article>
          <article id="dictado" tabIndex={-1}>
            <h2>Dictado opcional en cada respuesta</h2>
            <p>El dictado está disponible en 20 campos de texto, incluidos nombre, correo y WhatsApp. Antes del micrófono se informa de su uso: al pulsarlo solicitas enviar tu grabación a Groq para transcribirla en español; el navegador gestiona el permiso de grabación. La voz no se anonimiza antes de enviarla y puede contener los datos personales que dictes. Puedes completar todo por escrito.</p>
            <p>Cada grabación admite hasta 60 segundos y 4 MB. La transcripción se añade automáticamente al final del texto actual de ese campo, conservando lo ya escrito, y queda editable. Puedes deshacer la última inserción mientras no la hayas modificado. No enviamos tus respuestas escritas a Groq para este dictado ni usamos un segundo modelo para ordenar o reescribir el resultado. Revisa nombres, cifras y contactos en el propio campo.</p>
            <p>TUKNEX procesa la grabación en memoria y no la archiva en disco, base de datos ni almacenamiento del navegador. Puedes detener o cancelar. Cambiar de etapa, ocultar la pestaña, cerrar el apartado del campo o salir del cotizador cancela la operación pendiente y evita incorporar resultados tardíos. Si falla la transcripción, el audio puede permanecer solo en memoria para que solicites un reintento; se descarta al cancelar o abandonar ese contexto. No hay reintentos automáticos.</p>
            <p>El texto añadido pasa a la respuesta y sigue sus reglas de recuperación local o de envío; los campos de contacto continúan excluidos de la copia temporal. El audio ya enviado está sujeto a la <a href="https://console.groq.com/docs/your-data" target="_blank" rel="noreferrer">política de datos y controles de Groq</a>. El dictado no constituye una firma ni aceptación contractual.</p>
          </article>
          <article id="nexi" tabIndex={-1}>
            <h2>Ayuda opcional de NEXI con IA</h2>
            <p>NEXI generativo es una consulta separada del dictado. Cuando está disponible y autorizas cada consulta, enviamos a Groq una selección de respuestas del proyecto y preferencias visuales para generar sugerencias y un análisis orientativo. No enviamos los campos de identidad de la cuenta, correo, teléfono, DNI, contratos ni pagos. Ocultamos correos, enlaces y números reconocibles dentro de los textos; esta detección no garantiza anonimato. Evita información personal o confidencial.</p>
            <p>Durante el cuestionario público, el resultado se muestra en esta pestaña y no crea un informe interno ni una solicitud para el equipo. Las sugerencias que aceptes y la interpretación que apruebes pueden incorporarse a tu avance local y a las respuestas de la cotización si después la envías. El resultado no confirma alcance, viabilidad, precio ni contrato.</p>
            <p>La autorización de NEXI es independiente del dictado, del envío formal y de cualquier autorización comercial. Puedes continuar sin usar IA. El tratamiento del contenido enviado al proveedor está descrito en su <a href="https://console.groq.com/docs/your-data" target="_blank" rel="noreferrer">política de datos</a>.</p>
            <p>Para limitar el uso de IA y dictado conservamos contadores con un identificador derivado de la conexión, sin guardar en ellos textos, grabaciones ni direcciones IP en claro. Se limpian tras 48 horas mediante los procesos del servicio mientras está activo. Los intentos fallidos o cancelados pueden consumir cuota.</p>
          </article>
          <article id="informes" tabIndex={-1}>
            <h2>Informes internos de NEXI sobre solicitudes enviadas</h2>
            <p>Cuando el equipo autorizado pide un análisis de una solicitud guardada o de una propuesta ya registrada, TUKNEX conserva el informe generado, la versión de la información analizada y las revisiones posteriores del equipo. Las revisiones aprobadas pueden utilizarse para preparar una propuesta o un borrador de contrato que se revisa antes de compartirlo; el análisis no envía ni firma un acuerdo automáticamente.</p>
            <p>El administrador principal puede consultar estos informes. Los colaboradores autorizados solo acceden a los proyectos que tienen asignados. Los informes y las notas internas no se muestran directamente en la cuenta del cliente; los documentos que el equipo prepare y comparta tienen su propio contenido y permisos.</p>
            <p>El plazo de conservación de estos informes internos está pendiente de definición por TUKNEX. Para consultar tus datos o solicitar su corrección o eliminación, utiliza <a href="/contacto">Contacto</a>. No se aplica a estos informes el plazo de la copia temporal del navegador.</p>
          </article>
          <article id="solicitudes" tabIndex={-1}>
            <h2>Solicitudes enviadas y mensajes</h2>
            <p>Al enviar una solicitud formal, tus respuestas y el PDF quedan asociados a tu cuenta y pueden ser consultados por el equipo administrador. Los mensajes del formulario de contacto también se guardan para atender tu consulta. El consentimiento comercial del cotizador es opcional y separado. Una solicitud o estimación preliminar no constituye por sí sola un contrato.</p>
          </article>
          <article id="registros-anteriores" tabIndex={-1}>
            <h2>Registros anteriores autorizados</h2>
            <p>Pueden conservarse borradores compartidos antes de este cambio, con sus decisiones visuales y hasta 30 revisiones, conforme a la autorización y al plazo comunicado al crearlos. Ese plazo era de entre 7 y 90 días desde la creación; la limpieza periódica elimina los borradores vencidos del servicio activo. Si estaban vinculados a una cuenta, el equipo administrador puede identificar a su titular mediante el nombre y correo de esa cuenta. Una cookie de recuperación anterior puede conservar su vigencia original, de hasta 90 días.</p>
            <p>El flujo público actual no inicia ni actualiza esos borradores. Sus registros y servicios de compatibilidad permanecen separados de la recuperación local, de las solicitudes formales y de los contratos. Las funciones anteriores de transcripción y organización de textos tampoco describen el dictado directo actual. El equipo puede consultar y analizar registros autorizados desde su panel privado. Para consultar o solicitar la corrección o eliminación de datos anteriores, utiliza <a href="/contacto">Contacto</a>. La conservación técnica de copias de seguridad se atiende por separado en esas solicitudes.</p>
          </article>
          <article id="opiniones" tabIndex={-1}>
            <h2>Tus opiniones</h2>
            <p>Las opiniones sobre la aplicación o el servicio se guardan con tu cuenta para que el equipo pueda atenderlas. Solo se publican después de una revisión y si autorizas mostrar el comentario, la calificación y el nombre elegido. Sin esa autorización, el comentario es privado para ti y el equipo. Puedes actualizar tu opinión y retirar el permiso de publicación desde Mi opinión; al hacerlo deja de mostrarse en la página pública. Las observaciones de moderación son privadas y las respuestas del equipo pueden mostrarse junto a una opinión publicada.</p>
          </article>
          <article id="sesion-y-datos" tabIndex={-1}>
            <h2>Sesión y acceso a tus datos</h2>
            <p>Usamos una cookie necesaria para mantener abierta tu sesión durante 8 horas. Tu contraseña se protege y no se muestra al equipo. Un cliente puede consultar sus propios documentos; el administrador y los colaboradores autorizados acceden a los registros que les corresponden para gestionar el servicio.</p>
            <p>Para consultar, corregir o solicitar la eliminación de tus datos, contacta con TUKNEX desde <a href="/contacto">el formulario de contacto</a>. Las solicitudes se atienden considerando los documentos y servicios vinculados.</p>
          </article>
        </div>
      </section>
    </div>
  </PublicShell>;
}
