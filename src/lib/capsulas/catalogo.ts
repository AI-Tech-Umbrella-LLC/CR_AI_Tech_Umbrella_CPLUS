/**
 * CÁPSULAS («el porqué en el momento», serie Hábito, H-09): el catálogo. Diez lecciones de 60 a 90
 * palabras. Acá está solo lo que no depende de la persona; cuándo toca cada una y «su número» los
 * pone `motor.ts`.
 *
 * Tres reglas para los textos: explican, no regañan ni asustan; nunca recomiendan un producto ni
 * prometen un rendimiento; y la acción lleva a una pantalla que ya existe.
 */
export type Capsula = {
  /** Lo que dice el chip y el título de la hoja. Corta: tiene que caber entera a 320 px. */
  pregunta: string;
  cuerpo: string;
  accion: { texto: string; href: string };
};

export const CAPSULAS = {
  primer_fondo_anual: {
    // «Administrar fondos» solo abre los de emergencia y de paz; uno anual se edita donde las metas.
    pregunta: "¿Por qué apartar cada mes?",
    cuerpo:
      "El marchamo, la entrada a clases o un seguro no son sorpresas: llegan todos los años, casi en la misma fecha. Pesan porque se pagan con un solo mes. Si partís el monto entre los meses que faltan, cada aporte es más chico y, cuando llega la cuenta, la plata ya está apartada. El resto de tu mes sigue como lo planeaste. Si un mes no podés aportar, repartís esa diferencia en los que siguen.",
    accion: { texto: "Administrar metas", href: "/m/metas?administrar=1" },
  },
  planear_antes: {
    pregunta: "¿Por qué planear ahora?",
    cuerpo:
      "En los primeros días del mes casi todo está por decidir. Ajustar un sobre es más fácil ahora: todavía no hay que quitarle a uno para cubrir otro. Si ya sabés cuánto va a comida, a transporte y a gustos, cada compra se resuelve mirando un número. Del día 1 al 5 cambiás los límites directamente. Después también podés, con una confirmación de más.",
    accion: { texto: "Administrar sobres", href: "/m/gastos?administrar=1" },
  },
  cierre_de_mes: {
    pregunta: "¿Por qué mirar el cierre?",
    cuerpo:
      "En un mes hay gastos que decidiste y gastos que pasaron por inercia, como una suscripción que sigue activa o un antojo que se volvió costumbre. Ninguno es malo por sí solo. La diferencia es que los primeros los volverías a elegir. Buscá uno que no repetirías y decidí qué hacer con él: dejarlo, bajarlo o darle su propio sobre. Con uno por mes alcanza para que el siguiente se parezca más a tu plan.",
    accion: { texto: "Ver en qué se fue", href: "/m/gastos" },
  },
  deuda_cara: {
    pregunta: "¿Por qué abonar primero?",
    cuerpo:
      "Lo que abonás al capital deja de pagar intereses desde ese día. Con una tasa de más de 12 % al año, ese ahorro es seguro, y casi ninguna inversión puede ofrecer lo mismo con certeza. Por eso, mientras haya una deuda así, abonarle suele rendir más que invertir. No hace falta un monto grande: un extra pequeño y constante acorta el plazo. Cuidá también tu fondo de emergencia, para no pedir prestado ante un imprevisto.",
    accion: { texto: "Administrar deudas", href: "/m/deudas?administrar=1" },
  },
  primer_aporte: {
    pregunta: "¿Por qué invertir?",
    cuerpo:
      "Invertir es poner plata en algo que puede crecer con los años, como un negocio, un fondo o un título. La inflación es el aumento general de los precios: cuando suben, el mismo monto compra menos. Una inversión busca crecer más que los precios, pero no lo garantiza: su valor sube y baja, y se puede perder. Por eso se suele pensar a varios años y con plata que no vas a necesitar pronto.",
    accion: { texto: "Ver tu perfil de riesgo", href: "/m/mi-perfil-financiero" },
  },
  perfil_de_riesgo: {
    pregunta: "¿Por qué importa tu perfil?",
    cuerpo:
      "Tu perfil de riesgo dice cuánta variación tolerás en tus inversiones sin cambiar de plan. Tu arquetipo describe cómo tendés a decidir con la plata: qué te sale fácil y qué conviene cuidar. El Asesor los toma en cuenta: el arquetipo le marca el tono y el foco, y el riesgo, qué tener presente al hablar de inversiones. No cambian tus cifras ni deciden por vos. Si tu vida cambia, actualizá tus respuestas y el perfil cambia con ellas.",
    accion: { texto: "Actualizar tu perfil", href: "/m/perfil-financiero" },
  },
  fondo_de_emergencia: {
    pregunta: "¿Por qué tener un fondo?",
    cuerpo:
      "Un fondo de emergencia es plata apartada para lo que no se planea: un arreglo del carro, una consulta médica, un mes sin ingreso. Tiene que estar disponible cuando haga falta, sin usar una tarjeta ni vender una inversión en mal momento. Se mide en meses de gastos esenciales porque eso es lo que te da: tiempo para decidir con calma. Se arma de a poco: primero un mes, después el siguiente.",
    accion: { texto: "Administrar fondos", href: "/m/proteccion?administrar=1#fondos" },
  },
  interes_compuesto: {
    pregunta: "¿Por qué el tiempo suma?",
    cuerpo:
      "El interés compuesto es ganar también sobre lo que ya ganaste. Un ejemplo: si 100 crecen 5 % en un año, quedan 105. Al año siguiente, el 5 % se calcula sobre 105, y así cada vez. Al principio casi no se nota; con los años, una parte mayor del avance viene de lo acumulado y no de lo que aportás. Por eso el tiempo pesa tanto como el monto. Ningún rendimiento está garantizado.",
    accion: { texto: "Ver tus inversiones", href: "/m/inversiones" },
  },
  repartir_ingreso: {
    pregunta: "¿Por qué repartir primero?",
    cuerpo:
      "Cuando entra un ingreso, toda la plata parece disponible, aunque una parte ya tiene destino: la cuota, el recibo, la meta. Repartirla ese mismo día separa lo comprometido de lo que podés gastar. Si el ahorro sale primero, no depende de lo que sobre a fin de mes. Repartir acá no mueve plata en tu banco: es decidir para qué es cada parte. Lo que queda libre lo gastás sabiendo que lo demás ya tiene su lugar.",
    accion: { texto: "Administrar sobres", href: "/m/gastos?administrar=1" },
  },
  gasto_chico: {
    pregunta: "¿Por qué anotar lo chico?",
    cuerpo:
      "Un café o un parqueo no cambian el mes, pero veinte sí. El gasto chico pesa porque se repite y es fácil de olvidar. Anotarlo el mismo día toma unos segundos y evita reconstruir la semana de memoria. Con el total a la vista, decidís si lo seguís haciendo. Si un día se te pasa, lo anotás al siguiente y seguís: el registro sirve igual, porque lo que importa es ver el mes completo.",
    accion: { texto: "Ver en qué se va", href: "/m/gastos" },
  },
} as const satisfies Record<string, Capsula>;

export type CapsulaId = keyof typeof CAPSULAS;

export const esCapsula = (id: unknown): id is CapsulaId =>
  typeof id === "string" && Object.hasOwn(CAPSULAS, id);
