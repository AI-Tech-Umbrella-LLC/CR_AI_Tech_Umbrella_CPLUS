import Link from "next/link";
import { LegalShell } from "@/components/marketing/v3/legal-shell";
import { CORREO_PRIVACIDAD } from "@/lib/legal/version";

export const metadata = {
  title: "Política de privacidad — CARTERA+",
  description:
    "Qué datos recoge CARTERA+, para qué, con quién se comparten, cuánto se conservan y cómo ejercés tus derechos. Escrita a partir de lo que la aplicación hace de verdad.",
};

/**
 * Página pública (ver PUBLIC_PREFIXES en lib/supabase/middleware.ts). Tiene que abrir
 * SIN sesión: Play Console y App Store la revisan desde fuera de la app.
 *
 * Regla al editarla: cada afirmación tiene que corresponder a algo verificable en el
 * repositorio. Una política que promete de más es peor que una corta — lo que no se
 * cumple es exactamente lo que una autoridad revisa primero.
 */
export default function PrivacidadPage() {
  return (
    <LegalShell titulo="Política de privacidad">
      <p>
        Esta política explica qué información recoge <strong>CARTERA+</strong>, para qué la usa, con
        quién la comparte y qué podés hacer con ella. Está escrita a partir de lo que la aplicación
        hace hoy, no de lo que nos gustaría que hiciera.
      </p>

      <h2>1. Quién es responsable</h2>
      <p>
        El responsable del tratamiento es <strong>AI TECH UMBRELLA LLC</strong>, sociedad de
        responsabilidad limitada constituida en el estado de Florida, Estados Unidos, con domicilio
        en 2 S Biscayne Boulevard, Ste 3200 #7206, Miami, FL 33131. Para cualquier consulta sobre
        tus datos, escribinos a <a href={`mailto:${CORREO_PRIVACIDAD}`}>{CORREO_PRIVACIDAD}</a>.
      </p>
      {/* TODO legal: validar con abogado la cláusula de ley aplicable (Florida vs. CR). */}
      <p>
        Tratamos tus datos conforme a las leyes aplicables del estado de Florida y de los Estados
        Unidos y, respecto de los usuarios residentes en Costa Rica, respetamos los derechos que les
        reconoce la <strong>Ley N.º 8968</strong> de Protección de la Persona frente al Tratamiento
        de sus Datos Personales.
      </p>

      <h2>2. Qué datos recogemos</h2>

      <h3>2.1 Cuenta</h3>
      <p>
        Tu correo electrónico y tu nombre. Si te registrás con correo y contraseña, la contraseña se
        guarda cifrada y nunca en texto plano: nosotros no podemos leerla. También podés entrar con{" "}
        <strong>Google</strong>, y en ese caso recibimos de Google tu correo y tu nombre.
      </p>
      <p>
        En la app de iPhone también podés entrar con <strong>Apple</strong>. Recibimos tu correo, o
        la dirección privada que Apple genera si elegís ocultarlo, y la primera vez tu nombre, si lo
        compartís.
      </p>

      <h3>2.2 Perfil financiero personal</h3>
      <p>
        Lo que respondés en el cuestionario: edad, país, estado civil, cuántas personas dependen de
        vos, etapa de vida y tu preferencia de riesgo (seguridad, equilibrio o crecimiento), junto
        con las respuestas de comportamiento que usa el diagnóstico.
      </p>

      <h3>2.3 Datos financieros que ingresás</h3>
      <p>
        Ingresos, gastos, transacciones, presupuesto por sobres, deudas, inversiones, seguros,
        activos, metas y las cuentas con las que operás. Si registrás una tarjeta para la ingesta
        por correo, guardamos únicamente sus <strong>últimos cuatro dígitos</strong>, que sirven
        para reconocer de qué tarjeta habla cada aviso. De los pagos que llegan desde tu teléfono
        guardamos también el nombre de la tarjeta o del banco, durante 30 días, y por dónde llegó
        cada uno, que queda en el gasto.
      </p>
      <p>
        <strong>No pedimos ni guardamos credenciales bancarias.</strong> No hay usuario, clave ni
        conexión con tu banco: no existe el campo ni la tabla.
      </p>

      <h3>2.4 Contenido que generás</h3>
      <ul>
        <li>
          Tus conversaciones con <strong>My Agent C+</strong>.
        </li>
        <li>
          La memoria del asesor: hechos que el asistente anota de lo que le contás para no volver a
          preguntártelos. Puede incluir cosas personales que mencionés al pasar — trabajo, familia,
          planes.
        </li>
        <li>
          Las fotos de recibos que escaneás. Las de pólizas se leen para llenar el formulario y no
          las guardamos.
        </li>
        <li>
          Los correos de tu banco o comercio que reenviés a tu dirección de ingesta, y las
          propuestas de gasto que se extraen de ellos.
        </li>
        <li>
          Los pagos que llegan desde tu teléfono, con Apple Pay o con las notificaciones de las apps
          que elegís.
        </li>
      </ul>

      <h3>2.5 Preferencias</h3>
      <p>
        Moneda principal y de visualización, zona horaria, tema y preferencias de avisos. También si
        permitís usar la IA, con la fecha de cada decisión.
      </p>

      <h3>2.6 Diagnóstico</h3>
      <p>
        Informes de error para arreglar fallas. Están configurados sin datos personales, y antes de
        enviarse se depuran las direcciones de correo y las secuencias largas de dígitos.{" "}
        <strong>No grabamos tu pantalla</strong>: en una aplicación financiera eso filmaría montos,
        saldos y nombres.
      </p>

      <h3>2.7 Uso de la app</h3>
      <p>
        Qué días abrís la app, si terminaste el cierre del mes, cómo respondés a los avisos (por
        ejemplo, «Hoy no gasté»), si te enviamos un aviso al teléfono y, en los recordatorios, si lo
        abriste. No incluye montos, descripciones ni nada de lo que escribís; no sale de nuestra
        base de datos y no se usa para publicidad.
      </p>

      <h3>2.8 Avisos en tu teléfono</h3>
      <p>
        Si activás los avisos, guardamos un identificador que Apple o Google le asignan a la app en
        tu teléfono, el sistema (iPhone o Android) y cuándo la app lo registró por última vez. Sirve
        solo para enviarte los avisos: no es un identificador de publicidad.
      </p>
      <p>
        Te mandamos recordatorios y, si reenviás los correos de tu banco, un aviso cuando llega un
        gasto. El texto nunca lleva montos, comercios ni nombres de tus sobres o cuentas; puede
        decir cuántas cosas te faltan, como metas sin aporte o cuotas sin registrar. Los avisos son
        opcionales: se apagan en Cuenta, dentro de Avisos, o en los ajustes del teléfono.
      </p>

      <h2>3. Para qué usamos cada dato</h2>
      <div className="lg-tabla-wrap">
        <table className="lg-tabla">
          <thead>
            <tr>
              <th>Finalidad</th>
              <th>Base que la legitima</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Prestarte el servicio: guardar y mostrar tu información financiera</td>
              <td>Ejecución del contrato</td>
            </tr>
            <tr>
              <td>
                Responder con My Agent C+, leer tus fotos, sugerirte sobres, escribir la nota de tu
                perfil y recordar lo que le contás
              </td>
              <td>Tu consentimiento (el permiso para usar la IA)</td>
            </tr>
            <tr>
              <td>Leer los correos que reenviás para proponerte gastos</td>
              <td>Tu consentimiento</td>
            </tr>
            <tr>
              <td>Recibir los pagos de tu teléfono para proponerte gastos</td>
              <td>Tu consentimiento</td>
            </tr>
            <tr>
              <td>Compartir información dentro de un hogar</td>
              <td>Consentimiento de cada integrante</td>
            </tr>
            <tr>
              <td>Enviarte avisos y resúmenes en la app y por correo</td>
              <td>Tus preferencias de notificación</td>
            </tr>
            <tr>
              <td>Enviarte avisos en tu teléfono</td>
              <td>Tu consentimiento, cuando los activás</td>
            </tr>
            <tr>
              <td>Seguridad, prevención de abuso y límites de uso</td>
              <td>Interés legítimo</td>
            </tr>
            <tr>
              <td>Entender cómo se usa la app para mejorarla y no molestarte de más</td>
              <td>Interés legítimo</td>
            </tr>
            <tr>
              <td>Cobrar la suscripción y emitir comprobantes</td>
              <td>Contrato y obligación legal</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>4. Con quién compartimos</h2>
      <p>
        No vendemos tus datos ni los cedemos con fines publicitarios. Trabajamos con proveedores que
        los tratan por cuenta nuestra y solo para lo que se indica:
      </p>
      <div className="lg-tabla-wrap">
        <table className="lg-tabla">
          <thead>
            <tr>
              <th>Proveedor</th>
              <th>Para qué</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Supabase</td>
              <td>Base de datos y autenticación: es donde vive tu información</td>
            </tr>
            <tr>
              <td>Google (Gemini)</td>
              <td>Es la IA que usa la aplicación. Recibe lo que se detalla en la sección 5</td>
            </tr>
            <tr>
              <td>Stripe</td>
              <td>
                Cobro de la suscripción. Los datos de tu tarjeta se entregan directamente a Stripe y{" "}
                <strong>nunca pasan por nuestros servidores</strong>
              </td>
            </tr>
            <tr>
              <td>RevenueCat</td>
              <td>
                Gestión de suscripciones compradas en App Store y Google Play: recibe el
                identificador de tu cuenta, el producto comprado y el estado de la suscripción;
                nunca tu tarjeta, que la procesa Apple o Google. Transferencia internacional: EE.
                UU.
              </td>
            </tr>
            <tr>
              <td>Sentry</td>
              <td>Diagnóstico de errores. Sin datos personales y sin grabación de pantalla</td>
            </tr>
            <tr>
              <td>Upstash</td>
              <td>Control de límites de uso</td>
            </tr>
            <tr>
              <td>Vercel</td>
              <td>Alojamiento de la aplicación</td>
            </tr>
            <tr>
              <td>Apple (APNs) y Google (Firebase Cloud Messaging)</td>
              <td>
                Entregan los avisos en tu teléfono. Reciben el identificador de la sección 2.8 y el
                aviso, cuyo texto no lleva montos, comercios ni nombres de tus sobres o cuentas
              </td>
            </tr>
            <tr>
              <td>Google Workspace</td>
              <td>Buzón que recibe los correos que reenviás</td>
            </tr>
            <tr>
              <td>Resend</td>
              <td>
                Envío de los correos que te manda la aplicación: recibe tu dirección de correo y el
                contenido del mensaje
              </td>
            </tr>
            <tr>
              <td>Proveedores de precios de mercado</td>
              <td>
                Cotizaciones de acciones y cripto. Solo reciben el <em>símbolo</em> del instrumento:
                nunca tu identidad, tus montos ni tu cartera
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Sobre Gemini: usamos la API de pago de Gemini, cuyos términos establecen que Google no
        utiliza los datos enviados para entrenar sus modelos.
      </p>
      <p>
        <strong>Transferencias internacionales.</strong> Estos proveedores operan desde Estados
        Unidos, así que tus datos se almacenan y procesan en Estados Unidos, donde está constituida
        AI TECH UMBRELLA LLC, y por los proveedores indicados en esta sección bajo las salvaguardas
        contractuales de cada uno.
      </p>

      <h2>5. El asistente My Agent C+</h2>
      <p>
        My Agent C+ y la lectura de fotos funcionan con Gemini, la IA de Google. Según lo que uses,
        le mandamos:
      </p>
      <ul>
        <li>
          Lo que escribís: tus preguntas, la conversación reciente y los estados de cuenta que
          pegás.
        </li>
        <li>
          Tus finanzas: ingresos, movimientos, presupuesto, deudas, metas, inversiones, seguros y
          patrimonio, para que la respuesta tenga sentido en tu caso.
        </li>
        <li>
          Tu nombre y tu perfil: tu etapa de vida, cuántas personas dependen de vos, tus
          prioridades, tu tolerancia al riesgo, cuánto sabés de finanzas, cómo te sentís y decidís
          con la plata, y lo que escribiste sobre la vida que querés. También la memoria del asesor.
        </li>
        <li>Las fotos de recibos y pólizas que escaneás.</li>
        <li>
          El comercio de un movimiento y los nombres de tus sobres, para sugerirte en cuál va.
        </li>
      </ul>
      <p>
        <strong>Tu permiso.</strong> Antes de mandar algo a Gemini desde tu cuenta te pedimos
        permiso, aparte de esta política. Si elegís «Ahora no», My Agent C+ no responde, no leemos
        fotos y la IA no te sugiere sobres; lo demás sigue igual. Podés cambiarlo cuando quieras con
        «Permitir la IA de Google», en Configuración o en Cuenta. Si lo apagás, desde ese momento no
        mandamos nada más desde tu cuenta.
      </p>
      <p>
        <strong>Si compartís un hogar,</strong> el permiso es de cada persona. Si otra persona de tu
        hogar usa el Asesor, sus consultas incluyen las finanzas de todo el hogar, también las que
        registraste vos, aunque hayas elegido «Ahora no». Tu perfil, tus conversaciones y tu memoria
        del asesor no se incluyen.
      </p>
      <p>
        <strong>El asistente nunca ejecuta nada por su cuenta.</strong> Cuando propone registrar un
        gasto o un movimiento, aparece una tarjeta editable y no se escribe nada hasta que vos
        confirmás.
      </p>
      <p>
        <strong>Conversaciones:</strong> se conservan <strong>7 días</strong> y después se borran
        automáticamente.
      </p>
      <p>
        <strong>Memoria del asesor:</strong> podés verla, editarla, borrar cada hecho por separado o
        vaciarla entera desde Configuración. No tiene un interruptor propio: si apagás el permiso de
        la IA, deja de anotar cosas nuevas, y lo que ya anotó queda hasta que lo borres.
      </p>

      <h2>6. Pagos que llegan por correo o desde tu teléfono</h2>

      <h3>Correos que reenviás</h3>
      <p>
        Podés reenviar los avisos de tu banco o comercio a una dirección personal que la aplicación
        genera para vos. Esos mensajes se guardan y se convierten en propuestas de gasto que vos
        revisás y aceptás o descartás: <strong>nada se registra solo</strong>, salvo que vos lo
        enciendas en Configuración; ahí podés apagarlo cuando quieras.
      </p>
      <p>
        <strong>Retención: 30 días.</strong> Pasado ese plazo eliminamos el mensaje y su propuesta,
        la hayas resuelto o no. Si borrás tu cuenta antes, se van con ella. Si compartís un hogar,
        sus integrantes también ven esas propuestas, y si te vas de él vale lo que dice la sección
        7.
      </p>
      <p>
        La dirección se puede revocar, pero hoy esa acción no está disponible desde la aplicación:
        pedila a <a href={`mailto:${CORREO_PRIVACIDAD}`}>{CORREO_PRIVACIDAD}</a> y dejará de
        funcionar. Si nunca reenviás nada, esa dirección no recibe ni guarda nada.
      </p>

      <h3>Pagos con Apple Pay</h3>
      <p>
        Si lo encendés en Configuración, un atajo de tu iPhone nos manda los datos de cada pago con
        Apple Pay: comercio, monto, fecha y nombre de la tarjeta, que puede incluir sus últimos
        cuatro dígitos. Nunca recibimos el número completo de la tarjeta ni tus claves.
      </p>

      <h3>Notificaciones en iPhone</h3>
      <p>
        También podés usar un atajo que nos manda el texto de las notificaciones de las apps que vos
        elegís, como Wallet o la de tu banco. Lo leemos en el momento para saber si es un pago. Si
        lo es, guardamos solo sus datos: comercio, monto, moneda, fecha y tarjeta o banco.{" "}
        <strong>El texto de la notificación no se guarda.</strong> Si no es un pago, como un código
        de seguridad, una clave, un saldo o una promoción, lo descartamos y anotamos únicamente el
        motivo, sin el contenido.
      </p>

      <h3>Notificaciones en Android</h3>
      <p>
        Si tu versión de la app de Android incluye «Pagos por notificación», podés darle acceso a
        tus notificaciones y elegir de cuáles apps leerlas. Android da un solo permiso para todas
        las apps, pero <strong>de las que no elegís no leemos el texto</strong>. La lista de apps de
        tu teléfono se usa solo para que elijas: no nos llega.
      </p>
      <p>
        <strong>Qué se lee y qué se manda.</strong> De las apps que elegís, tu teléfono lee el
        título, el subtítulo y el texto de cada notificación, también con CARTERA+ cerrada, y decide
        ahí mismo si parece un pago. Si lo parece, nos manda de qué app es, el título, el subtítulo,
        el texto, la fecha y la hora. Lo que no parece un pago, o menciona una clave, un código o
        una contraseña, se descarta en tu teléfono: no nos llega ni se guarda.
      </p>
      <p>
        <strong>Qué se guarda.</strong> Lo que nos llega lo tratamos igual que en iPhone: guardamos
        solo los datos del pago, no el texto. En tu teléfono quedan, cifrados, las apps que
        elegiste, el identificador de tu cuenta, la llave que lo conecta con ella, la fecha del
        último envío, las notificaciones que todavía no se pudieron mandar y una marca de los pagos
        ya leídos, sin su texto, para no repetirlos. Una notificación que no se pudo mandar en 3
        días ya no se manda y se borra.
      </p>
      <p>
        <strong>Cómo se apaga.</strong> En Cuenta, dentro de «Pagos por notificación». Al apagarlo
        ahí o cerrar sesión se borra lo que quedó guardado en el teléfono; tus gastos siguen en tu
        cuenta. También podés quitarle el acceso en los ajustes de Android: deja de leer y borra lo
        que esperaba salir, pero la lista de apps y la llave quedan en el teléfono hasta que lo
        apagues en la app. Si lo apagás en Configuración, dejamos de aceptar esos pagos al instante,
        y el teléfono deja de leer cuando comprueba que su llave ya no sirve.
      </p>

      <h3>Todos los pagos que llegan desde tu teléfono</h3>
      <p>
        Los pagos esperan a que vos los guardes o los quites: <strong>nada se registra solo</strong>
        , salvo que lo enciendas en Configuración. Si compartís un hogar, sus integrantes también
        los ven. Lo que recibimos para proponerte cada pago se borra a los 30 días, lo hayas
        resuelto o no; los gastos que guardaste quedan en tu cuenta. Podés apagarlo cuando quieras
        en Configuración: la llave del atajo o de tu teléfono deja de servir al instante.
      </p>

      <h2>7. Hogar compartido</h2>
      <p>
        Si formás parte de un hogar, sus integrantes ven la información financiera compartida:
        movimientos, presupuesto, deudas, metas y patrimonio del hogar. Tus conversaciones con My
        Agent C+ y la memoria del asesor <strong>no</strong> se comparten.
      </p>
      <p>
        Si salís de un hogar o borrás tu cuenta siendo integrante, tus registros se reasignan a la
        persona titular, porque forman parte de las cuentas compartidas. Si quien borra la cuenta es
        la titular, el hogar se disuelve y sus datos se eliminan.
      </p>

      <h2>8. Cuánto conservamos cada cosa</h2>
      <div className="lg-tabla-wrap">
        <table className="lg-tabla">
          <thead>
            <tr>
              <th>Dato</th>
              <th>Cuánto</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Cuenta, perfil y datos financieros</td>
              <td>Mientras tu cuenta exista</td>
            </tr>
            <tr>
              <td>Conversaciones con My Agent C+</td>
              <td>7 días</td>
            </tr>
            <tr>
              <td>Memoria del asesor</td>
              <td>Hasta que la borres</td>
            </tr>
            <tr>
              <td>Tus decisiones sobre el permiso de la IA</td>
              <td>Se eliminan al borrar la cuenta</td>
            </tr>
            <tr>
              <td>Correos reenviados y sus propuestas</td>
              <td>30 días</td>
            </tr>
            <tr>
              <td>Pagos que llegan desde tu teléfono y esperan que los guardes</td>
              <td>30 días</td>
            </tr>
            <tr>
              <td>Registros de auditoría</td>
              <td>Se eliminan al borrar la cuenta</td>
            </tr>
            <tr>
              <td>Uso de la app</td>
              <td>Se elimina al borrar la cuenta</td>
            </tr>
            <tr>
              <td>Identificador para avisos</td>
              <td>
                Hasta que apagues los avisos en la app, cierres sesión en ese teléfono o borres la
                cuenta. Si los apagás en los ajustes del teléfono, la próxima vez que abrás la app.
                También se elimina cuando Apple o Google informan que ya no es válido
              </td>
            </tr>
            <tr>
              <td>Eventos de seguridad</td>
              <td>Se conservan anonimizados, sin vínculo con vos</td>
            </tr>
            <tr>
              <td>Facturas y comprobantes de pago</td>
              <td>
                Quedan en Stripe por el plazo que exige la normativa contable, aunque borres la
                cuenta
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>9. Tus derechos</h2>
      <p>
        Tenés derecho de acceso, rectificación, cancelación y oposición, y a llevarte tu
        información. Buena parte se ejerce sola desde la aplicación:
      </p>
      <ul>
        <li>
          <strong>Acceso y portabilidad:</strong> «Descargar mis datos» en Ajustes te entrega tu
          información en un archivo.
        </li>
        <li>
          <strong>Rectificación:</strong> podés editar cualquier dato donde lo registraste.
        </li>
        <li>
          <strong>Cancelación:</strong> «Eliminar cuenta» en Ajustes. Los pasos están en{" "}
          <Link href="/eliminar-cuenta">Cómo eliminar tu cuenta</Link>.
        </li>
        <li>
          <strong>Memoria del asesor:</strong> borrala por hecho o entera desde Configuración.
        </li>
      </ul>
      <p>
        Para cualquier otra solicitud, escribinos a{" "}
        <a href={`mailto:${CORREO_PRIVACIDAD}`}>{CORREO_PRIVACIDAD}</a>. Respondemos dentro de los
        plazos de la Ley 8968 y su reglamento.
      </p>

      <h2>10. Seguridad</h2>
      <ul>
        <li>Todo viaja cifrado (HTTPS).</li>
        <li>
          Cada cuenta está aislada en la base de datos con reglas a nivel de fila: una consulta no
          puede devolver datos de otra persona aunque se lo pida.
        </li>
        <li>No existen credenciales bancarias en el sistema.</li>
        <li>Borrar la cuenta exige un código enviado a tu correo.</li>
      </ul>
      <p>
        Ningún sistema es infalible. Si detectamos una brecha que te afecte, te lo comunicaremos y
        lo reportaremos a la autoridad correspondiente.
      </p>

      <h2>11. Menores de edad</h2>
      <p>
        El servicio es para mayores de 18 años. No recogemos datos de menores a sabiendas; si
        detectamos una cuenta de una persona menor de edad, la eliminamos.
      </p>

      <h2>12. Cookies y almacenamiento local</h2>
      <p>
        Usamos lo mínimo para que la aplicación funcione: una cookie de sesión que te mantiene
        conectado, y almacenamiento del navegador para tu zona horaria, tu tema y preferencias de la
        interfaz. <strong>No usamos cookies de publicidad ni de seguimiento de terceros.</strong>
      </p>

      <h2>13. Cambios</h2>
      <p>
        Si esta política cambia, actualizamos la fecha del encabezado y, cuando el cambio sea
        relevante, te avisamos dentro de la aplicación.
      </p>

      <h2>14. Contacto</h2>
      <p>
        AI TECH UMBRELLA LLC · 2 S Biscayne Boulevard, Ste 3200 #7206, Miami, FL 33131 ·{" "}
        <a href={`mailto:${CORREO_PRIVACIDAD}`}>{CORREO_PRIVACIDAD}</a>
      </p>
    </LegalShell>
  );
}
