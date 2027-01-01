# Changelog · CARTERA+ Experience 2.0

Cambios del programa, del más nuevo al más viejo. Cada entrada incluye:

- la fecha;
- la etapa;
- qué cambió;
- PR o rama;
- la evidencia.

## 1-ene-2027 · Compras vencidas y el CI tras el cambio de mes (Tren 18, pedido por David)

PR #1265. Sin migraciones ni banderas: llega a la web y a las apps de las tiendas al desplegar.

- **Una suscripción vencida ya no encierra a la persona en `/m/sin-plan`** (PR #1263).
  - Restaurar mira la fecha de fin: una vencida no cuenta como activa.
  - Si al restaurar no llega el plan, vuelve la lista de planes con un aviso. Después de una compra real sigue «Tu compra se registró».
  - Quien vence y vuelve a comprar con la app abierta entra: si a los 5 s sigue en esa pantalla, se carga de nuevo.
  - Evidencia: `tests/unit/compras-sesion.test.ts` y `tests/unit/espera-del-plan.test.ts`.

- **En `/transacciones` web, una categoría larga se acorta con «…»** en vez de empujar la página en el teléfono. Con eso, F-9 (doc 16) deja de reproducirse en esa pantalla a 320 px y sale de los defectos conocidos; sigue en `/dashboard` y `/gastos`. Evidencia: `tests/a11y/responsivo-web.spec.ts`. David aprobó las 2 capturas, a 390 px en claro y oscuro.

- **El smoke no se rompe el día 1 de cada mes.** Sin presupuesto del mes, el titular de Hoy y la tarjeta se llaman «Flujo del mes», y la prueba encontraba los dos. Ahora busca la tarjeta. Evidencia: `tests/e2e/smoke.spec.ts`.

## 30-dic-2026 · La web de patrimonio con los números del teléfono y los pendientes de la auditoría (Tren 15, pedido por David)

Sin migraciones ni banderas: llega a la web y a las apps de las tiendas al desplegar.

- **`/patrimonio` web dice lo mismo que el teléfono.**
  - La tabla y el detalle calculan cada posición con el motor de la hoja de `/m/inversiones`. Con costo cero salía $0, y una acción registrada en colones mostraba los colones con «$». Una cotizada sin precio ya no inventa valor ni ganancia.
  - La dona por categoría convierte sus montos a la moneda en que se muestra, como la de al lado.
  - Una posición vendida entera dice «Vendida entera».
  - El detalle y el «Historial de valoración» usan solo los valores guardados de esa posición. Antes dibujaban el total de la cartera, o una recta inventada entre el costo y el valor de hoy. Sin valores propios, el gráfico dice que falta historial.
  - El detalle se carga al abrirlo.
  - Evidencia: `tests/unit/patrimonio-web-numeros.test.tsx`.

- **Un valor actual de 0 se guarda como 0.** En una posición manual guardaba lo invertido. Vacío sigue valiendo lo invertido. Vale para el alta y la edición, en la web y en el teléfono. Evidencia: `src/modules/wealth/engine/holding-payload.test.ts`.

- **El pago de un plan a plazo se ve en su hoja** de `/m/inversiones`, sin cerrarla. Se podía registrar, pero no se leía ni tenía dónde mostrarse. Evidencia: `tests/unit/hoja-de-inversion.test.tsx` y `tests/unit/lectura-de-la-hoja.test.ts`.

- **El gráfico que se recorre con el dedo separa los puntos por fecha**, no por orden: en `/m/patrimonio` («Administrar») y en la hoja de un plan a plazo. Evidencia: `tests/unit/grafico-por-fecha.test.tsx`.

- **Un corte del servidor de correo al autenticar termina como error del sondeo**, con su registro, y el siguiente sigue normal. Antes salía como `unhandledRejection`. No cambia qué correos se leen, se marcan ni se borran. Evidencia: `tests/unit/imap-corte-al-autenticar.test.ts`.

## 28-dic-2026 · Vender, retirar y dar de alta inversiones (Tren 13, pedido por David)

Sin migraciones ni banderas: llega a la web y a las apps de las tiendas al desplegar. Sale de probar las 23 categorías con la app corriendo contra una base local.

- **Vender y retirar.**
  - No se venden más unidades de las que hay, y en una cotizada hay que decir cuántas. Antes el ingreso se registraba igual, aunque la posición no bajara.
  - De una posición manual se retira un monto, sin unidades. «Vendí o retiré todo» la deja en cero aunque se haya recibido otro monto.
  - Una vendida entera queda en la lista como «Vendida entera». No suma al valor ni a lo invertido, no proyecta ingresos y no avisa de cobros. Aportarle la vuelve a abrir.
  - «Unidades vendidas» tiene su propio campo: la coma siempre es decimal y dice cuántas quedan.
  - Evidencia: `tests/unit/venta-de-posicion.test.tsx` y `tests/unit/posicion-cerrada.test.ts`.

- **Dar de alta y aportar.**
  - Una cotizada exige símbolo, y precio de compra o cantidad. Sin eso, $2.000 quedaban como 1 unidad y el nombre se usaba como símbolo.
  - El alta pide la fecha de compra, y aportar ya no la cambia. De ahí sale la alerta de años.
  - Al aportar se sugiere el precio actual, en la moneda de la posición, y se dice si es ese o el promedio.
  - Evidencia: `tests/unit/alta-de-cotizada.test.ts`, `tests/unit/fecha-de-compra.test.ts` y `tests/unit/precio-del-aporte.test.tsx`.

- **Notas estructuradas.**
  - «Al vencimiento» se guarda así, con su fecha, y no como un pago trimestral.
  - La barrera se explica como nivel: al 65 %, el riesgo empieza en una caída de más del 35 %.
  - Evidencia: `tests/unit/nota-al-vencimiento.test.ts` y `tests/unit/nota-estructurada.test.ts`.

- **La hoja abierta muestra el valor nuevo** después de confirmar un aporte o registrar una valuación. Evidencia: `tests/unit/hoja-con-valor-al-dia.test.tsx`.

- **La hoja de una nota muestra sus cupones cobrados al abrirse.** Los pedía solo para acciones, ETF y cripto, y decía que no había ninguno. Evidencia: `tests/unit/lectura-de-la-hoja.test.ts`.

- **Las alertas de precio se leen con sus decimales** en la web clásica, en el aviso (campana y correo) y en el Asesor, que dice el mismo precio en la frase y en la tarjeta. Una alerta a US$60,50 decía «$61», y una cripto de centavos, «$0». No cambia el precio guardado, ni cuándo se dispara. Evidencia: `tests/unit/alerta-dice-su-precio.test.tsx`, `tests/unit/alerta-avisa-su-precio.test.tsx` y `tests/unit/action-lane.test.ts`.

- `tests/unit/inversiones-23-categorias.test.ts` recorre las 23 categorías y deja 12 defectos conocidos como pendientes.

## 28-dic-2026 · Flujo más liviano y la foto del mes sin ceros (Tren 11, pedido por David)

- **Flujo · Resumen y Recurrentes leen solo lo que pintan.**
  - Armaban la vista completa de la base (18 lecturas) para que el mes quedara materializado. De ella, Resumen usaba la liquidez y Recurrentes nada.
  - Ahora `materializarMes` hace solo lo que escribe: ingresos recurrentes, líneas derivadas y la foto del mes anterior. Las demás pantallas siguen con `loadBaseView`, en el orden de siempre.
  - En un banco local, con datos inventados y 40 ms por respuesta, Resumen baja de 1.037 a 795 ms de servidor y Recurrentes de 894 a 585 ms. El HTML y las escrituras son iguales en 15 rutas con dos cuentas.
  - Evidencia: `tests/unit/materializar-mes.test.ts`. Falta medirlo en producción.

- **La foto del mes no se pisa con ceros.**
  - Si fallaba una lectura, la foto (`monthly_snapshots`) se guardaba con ceros, en otra moneda o sin los datos del hogar, encima de la buena. Pasaba al abrir la app y en el cron mensual.
  - Ahora no se guarda y queda la anterior. El cron sigue con las demás personas. Se registra el mes y el código del error, sin datos de la persona.
  - El cálculo no cambia. Las fotos que ya se guardaron mal no se corrigen solas.
  - Evidencia: `tests/unit/foto-del-mes-sin-ceros.test.ts`, que hace fallar cada lectura.

## 28-dic-2026 · Números de cada inversión, campo de monto y navegación sin colas (Tren 10, pedido por David)

Sin migraciones ni banderas: llega a la web y a las apps de las tiendas al desplegar.

- **Cada posición de «Administrar inversiones» muestra su valor real.**
  - La fila, el selector de «Aportar» y la hoja calculan cantidad × precio, o el valor manual. Antes pasaban por el rendimiento, y una posición de costo cero salía en $0.
  - Una acción, un ETF o una cripto registrados en colones se convierten a dólares. Antes salía el monto en colones con «$».
  - Los precios por unidad llevan sus decimales («$28,10», «$0,1495»). Los totales siguen enteros.
  - El centro del anillo dice «valor actual», y un rendimiento de 0,0 % va en neutro.
  - Evidencia: `tests/unit/inversiones-numeros-por-posicion.test.tsx`, `tests/unit/precio-por-unidad.test.ts` y `tests/unit/importes-de-posicion.test.ts` (400 posiciones normales sin cambios).

- **Lo invertido es lo que se pagó.**
  - Salía de cantidad × un promedio guardado con dos decimales. Ahora ese promedio se recupera de `cost_basis` cuando la diferencia es solo ese redondeo. Con `cost_basis` en 0 o sin dato, queda como estaba.
  - Las compras sucesivas, el aporte del mes, la venta y el ajuste de precio dejan de acumular el error.
  - **Cambia totales:** «Invertido», ganancia y rendimiento de las posiciones con ese redondeo, también en la web y en Patrimonio. Las fotos diarias ya guardadas no se tocan.
  - Evidencia: `tests/unit/lo-invertido-es-lo-pagado.test.ts` y `tests/unit/editar-inversion-tres-decimales.test.tsx`.

- **El campo de monto abre con cualquier número guardado.**
  - Con tres decimales se dibujaba sin fin y la hoja no abría: «Editar» se caía con un dividendo del 4,125 %.
  - En porcentajes, precios por unidad y «Unidades vendidas», «4,125» vale 4,125. En un monto, la lectura no cambia.
  - Evidencia: `tests/unit/campo-de-monto.test.tsx`.

- **Las insignias, el aviso del ritmo y la foto del widget ya no frenan la navegación.**
  - Eran acciones de servidor, que esperan en la misma cola que la navegación. Ahora se piden por GET (`/api/insignias`, `/api/ritmo` y `/api/widget`), con sesión obligatoria, cabecera propia y respuesta sin guardar.
  - Evidencia: `tests/unit/lecturas-propias.test.ts`.

## 28-dic-2026 · La hoja de una inversión (#1236, Tren 9, pedido por David)

- **No muestra un gráfico ajeno.** En acciones, ETF y cripto dibujaba el total de la cartera, no esa posición. El de los planes, con los valores de su estado de cuenta, sigue.
- **La X cierra con el mouse**, en todas las hojas del kit anterior.
- **Se lee de una vez.** Al abrir pide una sola acción, `getHoldingDetailAction`, en lugar de cuatro en una posición cotizada.
- **«Registrar renta» propone el monto en la moneda del activo.** Antes proponía el convertido a la moneda principal.
- Evidencia: `tests/unit/hoja-de-inversion.test.tsx` y `tests/unit/hoja-inferior-cierre.test.ts`.
- Pendiente: la web clásica usa la misma serie en el detalle y en «Historial de valoración».

## 27-dic-2026 · Hoy liviano, dos monedas, Configurar y avisos (#1234, Tren 7, pedido por David)

- **Hoy v2 espera solo lo que pinta.**
  - Con la interfaz nueva, `/m` esperaba también lo de la pantalla anterior: el panel completo, las 9 fichas, los movimientos recientes, la liquidez, los frascos y la configuración.
  - Ahora pide «libre para gastar», los pagos por revisar, el nombre, la vista del mes y la próxima acción. La configuración, solo en una cuenta sin datos.
  - La vista del mes se queda porque materializa el mes. Lo que se ve no cambia, y con la interfaz anterior se pide lo de siempre.
  - Evidencia: `tests/unit/hoy-v2-cargas.test.ts`. Falta medir el tiempo de carga en producción.

- **Cada fondo lleva el símbolo de su moneda.**
  - Los fondos se calculan en la moneda principal, y el plan de acciones y la fila «Fondo» de Hoy · Progreso los rotulaban con la de visualización. Lo mismo pasaba con el aporte de una meta en «Pausá…» y «Evaluá… como inversión».
  - Es solo el rótulo: no se convierte ningún monto. Con una sola moneda no cambia nada.
  - Evidencia: `tests/unit/fondos-moneda.test.tsx` y `tests/unit/hoy-progreso-v2.test.ts`.

- **Montos de Acciones y de Planes · Metas con dos monedas.**
  - «Pausá…» convierte el aporte antes de medir el interés que evita, e «Intereses evitados» suma todo en la moneda de la pantalla.
  - En Planes · Metas, el aporte requerido se convertía dos veces: salía inflado, o una meta atrasada figuraba a tiempo.
  - «Bajá el aporte de…» también resta en una sola moneda. Hoy ninguna regla lo recomienda.
  - Evidencia: `tests/unit/acciones-dos-monedas.test.ts`.

- **Configurar guarda bien los fondos y las metas.**
  - El objetivo de un fondo se guarda en la moneda del fondo, convertido con las tasas de siempre (`getFxRates`). Antes ₡500.000 podía quedar en $500.000. Sin tasa, no se guarda.
  - Guardar un aporte ya no borra la fecha, la prioridad, el lugar de la plata, la póliza ni la marca de esencial. En las metas tampoco borra la categoría ni achica el monto del período. Pasaba desde #676 (26-ago).
  - **No se corrige solo:** lo que ya se borró no se puede recuperar desde la meta, y un monto del período que quedó achicado se arregla editando la meta.
  - Evidencia: `tests/unit/configurar-fondo-moneda.test.tsx` y `tests/unit/configurar-conserva-la-meta.test.tsx`.

- **Avisos con freno.**
  - En una cuenta sin nada que avisar, los detectores de la campana corrían enteros en cada visita. Esa pasada se anota en el almacén compartido y vale una hora. Una cuenta con avisos sigue con sus 12 horas.
  - Si el almacén falla o tarda más de 300 ms, se recalcula. A cambio, en esas cuentas un aviso nuevo puede tardar hasta una hora en salir.
  - Evidencia: `tests/unit/avisos-con-freno.test.ts`.

## 27-dic-2026 · Privacidad, salir de un hogar y Google Wallet (#1229, Tren 5, pedido por David)

- **La política de privacidad, en una sola publicación.** Texto aprobado por David el 27-dic. Reemplaza al #1149.
  - Pagos desde el teléfono (iPhone y Android), avisos en el teléfono, entrada con Apple, Resend, qué recibe Gemini y el permiso de la IA, también en un hogar compartido.
  - Corrige lo que la contradecía: la ayuda de Apple Wallet, `/eliminar-cuenta` y dos preguntas frecuentes. Los pagos por guardar llegan «desde tu teléfono o por el correo de tu banco».
  - La versión legal sube una vez: al desplegar, la app le pide a cada persona que acepte la nueva.
  - Evidencia: cada frase contrastada con el código que la respalda, y `tests/unit/legal-paginas.test.ts`.

- **Salir de un hogar.**
  - La llave del teléfono sigue siendo de su dueña y la dirección de correo se revoca: ninguna pasa a la persona titular.
  - Quitar a alguien es un solo paso: sale con sus filas reasignadas, o se avisa y no cambia nada. Borrar la cuenta ya no choca con datos repetidos de la titular.
  - Migraciones `20261227000030_llaves_no_cambian_de_duena.sql` y `20261227000031_salir_del_hogar_completo.sql`, aplicadas en producción.
  - Evidencia: `tests/rls/llaves-al-salir-del-hogar.rls.test.ts`, `tests/rls/salir-del-hogar.rls.test.ts` y `tests/unit/household-remove-member.test.ts`.
  - Pendiente: una línea de presupuesto derivada que pasó como «(2)» no se actualiza si después cambia su cuota.

- **Una billetera con el monto y la tarjeta en un renglón** se lee como pago y espera siempre a la persona. El formato no está visto en un teléfono. Evidencia: `tests/unit/leer-notificacion.test.ts`.

## 27-dic-2026 · Esqueleto sin campana, ingresos claros, cápsulas y ruta (Tren 6, pedido por David)

- **Al cambiar de pantalla ya no aparece la campana.**
  - Con la interfaz nueva, la pantalla de carga pintaba la cabecera anterior (chat, campana y menú) y la barra de abajo se ensanchaba. Ahora usa el marco nuevo y le guarda el lugar al «+».
  - «Administrar…», Configurar y el cambio de plan conservan la cabecera anterior, que es la que traen. Con la interfaz anterior no cambia nada.
  - Evidencia: `tests/unit/esqueleto-segun-ruta.test.tsx`.

- **«Qué tan estable es», en Flujo · Ingresos.**
  - Los seis meses llevan su nombre debajo. Un mes sin ingresos deja una línea de base en vez de desaparecer, y uno con muy poco se sigue viendo como barra.
  - Un «?» explica qué es cada barra y qué quiere decir «Varía ±N %». No cambia ningún cálculo.
  - Evidencia: `tests/unit/flujo-ingresos-v2.test.ts`.

- **Cápsulas (H-09), apagadas.** Bandera `NEXT_PUBLIC_CAPSULAS`.
  - Un chip «¿Por qué…?» en nueve pantallas de `/m`. Al tocarlo, una hoja con el número de la persona, una explicación corta y un paso siguiente. Son diez lecciones fijas, sin IA.
  - Como mucho una por día y nunca junto a otro aviso. La que se abrió o se descartó no vuelve, y la que nadie toca se retira a los tres días.
  - Lo visto y lo respondido queda en `product_events`, sin la cifra. Sin migración.
  - Evidencia: `tests/unit/capsulas-*.test.ts*` y `docs/metricas-de-producto.md`.

- **«Tu ruta» en Hoy · Progreso (H-11), apagada.** Bandera `NEXT_PUBLIC_RUTA`.
  - Al final de la pantalla: en qué etapa del camino está la persona, qué le falta con su cifra y una acción. Las cinco etapas, en una hoja.
  - Las etapas son las del motor de acciones, sin cambios. Cada una se confirma contra la fuente que la decide; si no coincide o no se pudo leer, la sección no aparece.
  - A quien no tiene inversiones en su plan no se lo manda a una pantalla bloqueada. Sin migración y sin IA.
  - Evidencia: `tests/unit/ruta-v2.test.ts` y `tests/unit/ruta-bandera.test.tsx`.

## 27-dic-2026 · Permiso de la IA, hora del precio, alertas y renovación (#1209, Tren 3, pedido por David)

- **Permiso antes de usar la IA (IA-1, App Store 5.1.2(i)).**
  - La primera vez que alguien abre el Asesor o elige una foto, la app dice qué se le manda a Gemini y para qué, con «Permitir» y «Ahora no» iguales. Se da o se retira en Configuración, en la web y en `/m`.
  - Sin permiso no sale nada: el candado está pegado al único envío a Google y se comprueba en cada intento. Los procesos sin sesión miran el permiso del dueño de los datos.
  - El permiso es de cada persona. El Asesor trabaja con las finanzas completas del hogar, y la pantalla lo avisa (decisión de David del 27-dic).
  - Al escanear, el permiso se comprueba antes de apartar el escaneo: sin permiso no se gasta cupo del hogar.
  - Las cuentas que ya existen también deciden. Migración `20261227000003_permiso_ia.sql`, aplicada en producción por David.
  - Evidencia: `tests/unit/permiso-ia-*.test.ts*`, `tests/unit/tope-de-escaneos.test.ts` y `tests/rls/ai-consents.rls.test.ts`.

- **El precio dice su hora cuando no es reciente (R-2, antes en #1228).**
  - «Precio del 26 dic, 14:05», en la zona de la persona: en cripto después de 90 minutos; en acciones y ETF, si es anterior a la última sesión que cerró. Con precio reciente no cambia nada.
  - En `/patrimonio`, `/m/inversiones` y Patrimonio · Inversiones v2. El valor y el rendimiento no cambian.
  - Evidencia: `tests/unit/precio-con-hora.test.ts` y `tests/unit/patrimonio-inversiones-v2.test.ts`.

- **Alertas de precio.**
  - Sin precio en vivo, el formulario ofrece «Reintentar» en vez de crear una alerta que el servidor iba a rechazar.
  - El objetivo y el precio se comparan en la misma moneda. Una inversión en colones quedaba siempre en «sube a» y no avisaba nunca.
  - Evidencia: `tests/unit/alertas-formulario-sin-proveedor.test.tsx` y `tests/unit/alertas-moneda.test.ts`.

- **Se anuncia la renovación del canal que cobra.** Con la tienda y Stripe a la vez, Cuenta y `/suscripcion` ya no le ponen la fecha de una al plan de la otra. Evidencia: `tests/unit/renovacion-del-canal-que-cobra.test.tsx`.

- **Peso.** `/m/perfil` deja de cargar Patrimonio y Control al arrancar: 357,2 kB, con tope de 592. Sin subir topes.

## 27-dic-2026 · Serie Hábito, precios y sesión (#1230, pedido por David)

- **Constancia en Hoy (H-04), apagada.**
  - Un chip en la cabecera de Hoy con los días seguidos. Al tocarlo, una hoja con el mes en puntos, los comodines que quedan y cómo se cuenta.
  - Cuenta el día en que la persona registró algo o respondió «Hoy no gasté». Abrir la app no cuenta, ni lo que la app escribe sola (aporte y prima del mes, recurrentes).
  - Diaria, con dos comodines automáticos por mes (`src/lib/constancia/reglas.ts`). La alternativa semanal sigue sin decidir.
  - Se calcula con `transactions` y `product_events`: sin migración, sin tabla y sin IA.
  - Bandera `NEXT_PUBLIC_CONSTANCIA`. Evidencia: `tests/unit/constancia-*.test.ts*`.

- **«Tu semana» en Flujo · Resumen (H-06), apagada.**
  - Una fila abre una hoja con la semana pasada, o la que está en curso: el ritmo del mes, el sobre que mejor se portó, lo inusual y una acción del motor.
  - Los datos se piden al abrirla, por `GET /api/tu-semana`, con la sesión de la persona. Sin migración y sin IA.
  - Bandera `NEXT_PUBLIC_TU_SEMANA`. Apagada, la API responde 404 y ninguna ruta cambia de peso.
  - Evidencia: `tests/unit/tu-semana-*.test.ts*` y `capturas/tu-semana-*.png`.

- **Ritual de cierre de mes (H-07), apagado.**
  - Fila «Cerrá tu mes» en Hoy · Progreso de `/m` v2, del día 28 al 5. Abre una hoja de cuatro pasos: el veredicto, hasta tres logros reales, un aprendizaje y los pendientes.
  - Motor puro en `src/lib/cierre-ritual/engine.ts`; los datos se leen al abrir la hoja, con la sesión de la persona. Sin migración y sin IA.
  - Bandera nueva `NEXT_PUBLIC_RITUAL_CIERRE`. Apagada, el peso de todas las rutas es idéntico al de `main`.
  - Los pendientes se cuentan sobre el presupuesto de ese mes, no sobre las metas y deudas de hoy (`getConteosCierre`).
  - Evidencia: `tests/unit/cierre-ritual*.test.ts` y `tests/unit/cierre-del-mes-datos.test.ts`. Capturas en `docs/experience-2.0/evidencia/`.

- **Día de pago (H-08), apagado.** Bandera `NEXT_PUBLIC_DIA_DE_PAGO`.
  - Después de guardar un ingreso, y desde Flujo · Ingresos, «Repartir este ingreso» propone cuánto va a los sobres, los fondos y las metas. La persona ajusta, revisa y confirma una vez.
  - Guarda los aportes a fondos y metas con la acción de siempre. Lo de los sobres es un plan y no se guarda. Sin migración.
  - `/m/ingresos` baja de 342,9 a 334,8 kB: «Administrar fuentes» se carga aparte.
  - Evidencia: `evidencia/dia-de-pago/` y `tests/unit/dia-de-pago-*.test.ts`.

## 27-dic-2026 · Fuera de etapa (EXTEND, pedido por David)

- **Pagos desde una notificación del teléfono (W-8).**
  - `/api/ingest/wallet` acepta el texto de una notificación de Wallet, de la app del banco o de un SMS. Las claves, los códigos, los rechazos y las promociones se descartan sin guardar ni registrar el texto.
  - El mismo pago por varios caminos queda una vez, con garantía de la base. Dos cafés iguales siguen siendo dos.
  - «Cómo llegó» dice «Notificación del teléfono», y la pregunta «¿Es el mismo pago?» también sale entre dos avisos del teléfono.
  - Configuración muestra solo el camino de cada teléfono cuando está `NEXT_PUBLIC_WALLET_SHORTCUT_27_URL`. Sin ella, ninguna pantalla cambia.
  - Migración `20261227000001_pagos_por_notificacion.sql`: aplicada en producción el 27-dic. Rama `feat/pagos-por-notificacion`.
  - Sin comprobar en un iPhone con iOS 27: el orden de las tres partes de Wallet, los nombres en español de Atajos y la vista previa oculta.
- **Aviso en el teléfono cuando llega un gasto por el correo del banco (W-6).**
  - Dice si quedó en su sobre o falta elegirlo. Uno por gasto, un resumen si son cuatro o más, nada de más de 3 horas.
  - Nunca lleva monto, comercio ni sobre (decisión de David): el tipo del mensaje no los admite. Un ajuste nuevo en Configuración, Cuenta → Avisos y Perfil.
  - De noche avisa, sin sonido en iPhone. En la mañana, un solo recordatorio si falta el sobre y no abrió la app.
  - Detrás de `NEXT_PUBLIC_PUSH`, apagada: ninguna pantalla cambia. Sin migración.
  - Rama `feat/push-gasto-detectado`. Evidencia: `tests/unit/push-gasto-detectado.test.ts` y `tests/unit/avisos-de-gasto-preferencias.test.tsx`.
  - Sin probar en un teléfono real.
- **Cierre de mes con el estado de cuenta (W-10).**
  - Al subir el archivo CSV del banco, la app lo compara antes de guardar nada: «Tenés 138 de 142 movimientos. Faltan 4.», con los que faltan ya marcados y un solo botón. Al terminar, la misma cuenta al día.
  - Antes se importaban todas las filas, también las ya registradas, y repetir el archivo lo duplicaba entero.
  - Lee el débito y el crédito en dos columnas, el encabezado que no está en la primera línea y los tabuladores. Si el archivo no dice si el dinero salió o entró, lo pregunta antes de comparar.
  - La hoja de `/m` y la ventana de la web comparten la lógica y el resultado. Reglas y límites: `docs/ingesta-correo.md`, «Comparar el archivo del banco».
  - Sin migración. Rama `feat/cierre-con-estado-de-cuenta`.

## 27-dic-2026 · Fuera de etapa (REFINE, pedido por David)

- **El precio que se ve en `/suscripcion` es el que se cobra.**
  - Quien paga por la web ve el precio de su período, y con código si le corresponde. Su propio plan va con lo que Stripe le cobra hoy.
  - Sin plan, el precio y el aviso de la prueba gratis coinciden con el checkout.
  - Mensual y sin código, nada cambia. En la tienda tampoco: esa página no muestra precios.
  - Evidencia: `tests/unit/suscripcion-precio-del-periodo.test.tsx`, que compara cada tarjeta con el precio que se le pide a Stripe.
  - Sin probar a mano con una suscripción anual de Stripe.

- **Una visita sin sesión ya no pone a trabajar a la app (R-3).**
  - `loadBaseView` comprueba la sesión antes de leer nada. El modo demo pasa como antes, y con sesión carga lo mismo y en el mismo orden.
  - Un redirect o un `notFound` dentro de la carga ya no se anota como error: sigue de largo (`unstable_rethrow`).
  - `/m`, `/m/mis-acciones`, `/m/deudas`, `/m/indicadores`, `/m/asesor`, `/m/configurar` y sus asistentes hacen lo mismo (`exigirSesionMovil`): sin sesión no consultan la base ni salen a proveedores.
  - Queda anotado en el PR: los demás catch que pueden tragarse un redirect.
  - «Administrar movimientos» también: sus lecturas van a la par de `loadBaseView` y no esperaban la comprobación.
  - Evidencia: `tests/unit/base-view-sin-sesion.test.ts` y `tests/unit/paginas-movil-sin-sesion.test.ts`. Sin cambios visuales.

- **Precios al día (R-1, R-4 y R-5).**
  - Ninguna pantalla espera a un proveedor por el bitcoin. Cripto se refresca cada minuto; acciones y ETF, cada 5 con el mercado abierto y hasta 20 minutos después del cierre.
  - En acciones y ETF, un precio de los 90 minutos antes del cierre vale como el de esa sesión. El del viernes vale el fin de semana.
  - Un correo avisa si los precios guardados envejecen, y otro cuando se recuperan (`OPS_ALERT_EMAIL`).
  - Un precio guardado no crea ni dispara alertas de precio: con los proveedores caídos, una alerta nueva podía quedar al revés.
  - Guía: `docs/market-data-feed.md`.
- **La app ya no cambia de claro a oscuro al entrar a Cuenta.**
  - El selector suponía «Sistema» mientras leía la preferencia y dejaba puesto el tema del teléfono. Ahora no escribe ni muestra nada hasta leerla.
  - Con «Sistema», la app sigue al teléfono desde cualquier pantalla de `/m`: un solo oyente, en el layout. Con la página oculta no cambia; al volver se pone al día.
  - Rama `fix/apariencia-en-perfil`. Evidencia: `tests/a11y/barra-inferior-movil-apariencia.spec.ts` y `tests/unit/apariencia-movil.test.ts`.
  - Sin comprobar en un iPhone: si iOS avisa cambios de apariencia al preparar la imagen del selector de apps.

## 27-dic-2026 · Fuera de etapa (EXTEND, aprobado por David)

- **Los pagos que esperan, a la vista (W-9).**
  - Hoy de `/m` v2 muestra una tarjeta con el pago más reciente, también en una cuenta sin datos del mes. En Transacciones van de primeros, en el grupo «Pagos por guardar»; reemplaza a la píldora «Por revisar · N».
  - Una sola hoja para los dos: el sobre y «Guardar gasto», sin ir a `?administrar=1`. Las dudas de W-2 y los posibles duplicados se contestan ahí antes de guardar, desde los dos lados; «No, son dos» queda guardado en el servidor (W-4). En toda la app la bandeja se llama «Pagos por guardar».
  - Bandejas anteriores (`/m` y web): fechas y casillas desde 5 pagos, «Del» y «Al» sin encimarse, sobre obligatorio al confirmar de a uno, importes con céntimos y ayuda cierta para Apple Pay y correo. Si parte de un lote falla, lo que falló sigue en la lista.
  - Panel de la web: un aviso que lleva a Transacciones.
  - «Administrar movimientos» dice «Abriendo…» y muestra el esqueleto en el acto. La carga pasa de 25 a 18 consultas en fila (con 40 ms de demora por consulta, de 1.332 a 1.060 ms).
  - Peso: `/m` 601,7 → 601,2 kB y `/m/transacciones` 366,5 → 338,6 kB, sin subir topes. La tarjeta y la hoja se cargan aparte, solo si hay pagos.
  - Evidencia: flujos completos contra un Supabase local con datos sintéticos (cero, uno y varios pagos, sin monto, dudas, corte de red, triple toque, ₡ en una cuenta en dólares); capturas a 320, 390 y 1280 px en claro y oscuro; axe sin faltas en lo nuevo. **Sin verificar en WebKit:** no está instalado en el entorno; falta un iPhone real.
  - Sin migración. Rama `feat/pagos-a-la-vista-sobre-main`.

## 26-dic-2026 · Fuera de etapa (EXTEND, aprobado por David)

- **Precios finales de los planes y Max en venta (REFINE, lista de David del 26-dic).**
  - `plan.ts` lleva los precios finales, de lista y con código de referido. Max (`wealth`) se vende junto a los otros tres.
  - La portada, `/empezar`, `/suscripcion` (las dos versiones), las preguntas y las pantallas de plan de `/m` se acomodan a tres o a cuatro planes.
  - Con `NEXT_PUBLIC_TIERS_V2` apagada nada cambia: `precios-bandera-apagada.test.tsx` compara contra el HTML de `main`.
  - Rama `feat/precios-atajo-y-sobre`, sin mezclar. Antes de encender la bandera, Stripe y las tiendas tienen que cobrar estos montos.

- **Pagos de Apple Wallet sin monto (W-1).**
  - Un pago que llega sin importe queda anotado en «Falta el monto», arriba de «Por revisar», en la web y en `/m`. Lo completa el aviso del banco o la persona.
  - Si el gasto de Wallet ya está registrado, el aviso claro del banco se une solo.
  - Migración `20261226000001_wallet_sin_monto.sql`: la aplica David a mano.
  - Rama `feat/wallet-monto-pendiente`. Sin pagos sin monto, ninguna pantalla cambia.
- **Cómo llegó cada gasto, y preguntar solo cuando hay duda (W-2).**
  - El detalle del movimiento dice «Cómo llegó» en la web, en la lista anterior de `/m` y en la hoja de edición v2. En «Por revisar», cada fila también.
  - Si un aviso del banco y un pago de Apple Pay podrían ser el mismo y no es claro, la fila del aviso lo pregunta. Solo con un candidato de cada lado.
  - Corregir un movimiento en la web o en la lista anterior de `/m` ya no le cambia el origen a «manual».
  - Sin migración. Rama `feat/gastos-origen-y-dudas`, encima de W-1.
- **Los avisos del banco entran solos si ya conocés el comercio (W-3).**
  - Interruptor en «Correos del banco», apagado por defecto. Solo compras con tarjeta de las cinco plantillas exactas, con sobre conocido y sin nada parecido en el hogar; ante la duda, «Por revisar».
  - Transacciones (web, `/m` anterior y `/m` v2) muestra plegado «Entraron solos», 7 días, con «Deshacer». Sin filas no dibuja nada.
  - «Recordar este comercio» también sale en los gastos que avisa el banco.
  - Migración `20261226000002_correo_registra_solo.sql`: la aplica David a mano. Sin ella, todo sigue como antes.
  - Privacidad, sección 6: «nada se registra solo, salvo que vos lo enciendas en Configuración; ahí podés apagarlo cuando quieras» (texto aprobado por David). La versión legal sube al 2026-12-26 y vuelve a salir la barra de aceptación.
  - Rama `feat/correo-registra-solo`, encima de W-2.
- **Recordar «No, son dos» y avisar si el correo del banco se queda callado (W-4).**
  - «No, son dos» se guarda por aviso y pago: no se vuelve a preguntar por ese par ni se une solo.
  - Transacciones (web, `/m` anterior y `/m` v2) avisa «Puede que el correo de BAC no esté llegando» si un pago de Apple Pay lleva 30 minutos sin su aviso y no llegó nada más de ese banco. Un aviso por banco, se puede cerrar y no afirma que algo falló. Sin nada que avisar no dibuja nada.
  - «Correos del banco» muestra cuándo llegó el último aviso de cada banco. Sin avisos no dibuja nada.
  - Migración `20261226000003_correo_vigilancia.sql` (dos columnas, sin tablas nuevas): la aplica David a mano. Sin ella, la pregunta vuelve como antes y el aviso no aparece.
  - Rama `feat/correo-vigilancia`, encima de W-3.

## 27-dic-2026 · M6 · paso 16

- **Arquitectura de información y navegación (doc 22).** Mapa de navegación completo, inventario de derechos por plan, matriz de descubribilidad, 9 hallazgos (⌘K perdido en el escritorio v2, sin búsqueda global, insignias sin pintar, volver a un padre fijo, contexto de Transacciones, sin atajos, tableta, derechos de plan sin aplicar y Cuenta desordenada) y 6 PR. Aprobado por Memo el 27-dic, con la búsqueda también en el teléfono, H-8 dentro del paso y Cuenta por secciones.
- **Matriz de paridad (doc 04)** al corte `7af3cf9b`, con la tableta y las brechas del doc 22.

## 27-dic-2026 · M5 · cierre del gate

- **Gate M5 · PR de cierre** (aprobado por Memo el 27-dic, «los 5 puntos»):
  - vibración al elegir una píldora que no estaba elegida o una vista (`SeleccionQueVibra`, un solo oyente para `/m`; nunca en interruptores ni botones comunes);
  - región principal: las pantallas v2 llevan `<main>` (Lighthouse lo marcaba; axe no, porque revisa la pantalla);
  - medición con y sin la dirección C, con la app v2 encendida: el vidrio no cuesta rendimiento (doc 21 §5.1). Se corrigen las cifras de Flujo y Patrimonio del PR 4, que eran del login: sin sesión no se pueden medir, y el script ahora se detiene si una página redirige;
  - la hoja arrastrable pasa a M6; lista para los teléfonos reales (doc 21 §5.2); doc 19 cerrado; revisión del gate en ESTADO.

## 26-dic-2026 · M5

- **M5 · paso 15 · PR 4 · vitrina, medición y documentación.** Vitrina interna `/m/dev/movimiento` (404 en producción): las 17 filas de la tabla 3 del doc 21 y la háptica, con repetir, cámara lenta (×0,25) y «Reducir movimiento». Su prueba en el CI (`tests/a11y/vitrina-movimiento.spec.ts`): WCAG 2.2 AA, nada a medio camino con «Reducir movimiento», ninguna propiedad de diseño animada y todo tocable mientras se mueve. Script `scripts/qa/medir-movimiento.mjs` y resultados en el doc 21 (§5.1): 59,9 cuadros por segundo en escritorio y con la CPU ×4; `rise` se queda en 0,8 s. Doc 11, la skill `cartera-motion` y la regla de movimiento, al día.

- **M5 · paso 15 · PR 3 · háptica.** `vibrar("seleccion")` (empezar, cambiar y terminar, como un selector del sistema) al elegir en `SelectorV2` y en `MenuV2`, y al cruzar el umbral del renglón que se desliza; `vibrar("guardado")` también al ajustar un sobre con el «ok» del servidor. Nunca ante un error ni en botones comunes: una prueba lista cada lugar donde vibra la app. Soltar el renglón usa `--mov-arrastre-suelta` (los 0,42 s que ya tenía).

- **M5 · paso 15 · PR 2 · estados de interacción.** `movimiento-v2.css` con los tokens `--mov-*`: presionar (baja en 90 ms, sube con resorte), pasar el mouse solo en escritorio, foco con fundido, validación sin temblor, el `pop` en la confirmación, fundido del esqueleto al contenido, vidrio que brilla al presionar. Menú y popover con entrada y salida (`PopoverV2` queda montado lo que dura su salida). `ExpandibleV2` nuevo. Las barras se llenan con `clip-path` y la perilla del interruptor con `transform`: nada de lo nuevo recalcula el diseño en cada cuadro.

- **M5 · paso 15 · PR 1 · tokens de movimiento.** Doc 21 aprobado. `--mov-*` en `tokens-semanticos` (30 interacciones, duración y curva), con los mismos valores que el mockup ya escribía suelto; con «Reducir movimiento» (sistema o ajuste de la app) todos valen 0. `tests/unit/movimiento-tokens.test.ts` ancla cada token a su regla del mockup y vigila los tiempos.

- **M5 · vitrina en el diff visual:** `/m/dev/sistema` entra a `scripts/qa/routes.json` (390 y 768 px, claro y oscuro).
- **M5 · PR 5 · «Reducir transparencia» y barra de estado.** Ajuste nuevo en Cuenta › Preferencias (`data-reducir-transparencia`, guardado en el teléfono y aplicado antes de pintar). Puente iOS `AccesibilidadCarteraPlugin` en `AppDelegate.swift` (sin tocar `project.pbxproj`) que lee Ajustes › Accesibilidad (`data-sistema-sin-transparencia`); si el iPhone lo pide, el interruptor se ve prendido y quieto. Cada regla de `prefers-reduced-transparency` tiene su gemela colgada de las dos marcas (el portador la genera en `direccion-c-v2.css`). `@capacitor/status-bar` hace que la barra de estado siga al tema de la app. El puente y la barra llegan con la próxima versión en las tiendas.

- **M5 · PR 4 · vitrina `/m/dev/sistema` y doc 20.** Cada token y componente nuevo con sus variantes y estados, en la dirección actual o la C y en claro u oscuro; 404 en producción. `tests/a11y/vitrina-sistema.spec.ts` la audita (WCAG 2.2 AA con las capas abiertas, teclado, 320/390/1280 px, esqueleto sin saltos, menos transparencia). Corrige H-5: en C oscuro, la capa de cada hoja montada tapaba la pantalla; H-6 y H-7, el alto y el tono del esqueleto; y H-8, el popover que en C quedaba debajo de la tarjeta siguiente.

- **M5 · PR 3 · diez componentes nuevos** en `m/components/sistema/` con `sistema-v2.css`: `MontoV2` (con `leerMontoTecleado`, que corrige F-2 en los campos), `FechaV2` y `SelectorV2` (selectores nativos del teléfono), `PopoverV2`, `MenuV2`, `AyudaContextualV2`, `ConfirmarV2`, `TablaFinancieraV2`, `EsqueletoV2` y `EstadoV2`. Solo muestran; ninguna pantalla los usa todavía.

- **M5 · PR 2 · estados con token.** `estados-v2.css` da a todo /m v2 foco visible con teclado (anillo de 2 px del acento; antes no había ninguna regla de foco), presionado (.97), deshabilitado (.45) y cargando (`aria-busy`, con indicador que gira y que se queda quieto con menos movimiento). Los tokens `--foco-color`, `--foco-ancho` y `--foco-separacion` se suman a `tokens-semanticos.css`.

- **M5 · paso 14 · Sistema de diseño 2.0 (doc 19), plan aprobado.**
  - PR 1: los tokens semánticos (`tokens-semanticos.css`) y la dirección C se generan desde los mockups con `portar-mockup.mjs`, con pruebas que exigen que la app sea la salida exacta y que nada aplique sin la bandera.
  - La bandera `NEXT_PUBLIC_DIRECCION_C` pone `data-direccion="c"` en `<html>`: encendida sola en las vistas previas de Vercel, apagada en producción.
  - Sin cambios visibles en producción.

## 26-dic-2026 · M4

- **E2-05 · la dirección C es la especificación visual.** Memo aprobó en el lienzo los 33 artboards `C-*`. Entran a `docs/cartera-plus-redesign/mockups/` con `direccion-c.css`, `canvas.json` (dos páginas: vigente e histórico) y los originales de las pantallas que faltaban en el repo, como histórico. Sin cambios en la app.

- **E2-04 · vidrio líquido en oscuro al 10 %.** Memo comparó 8, 10 y 15 % y fijó el 10 %. Se actualizan el doc 18, la decisión, la capa `opt-c.css`, el comparador y las láminas de la decisión. Sin cambios en la app.

- **M4 · paso 13 · Evolución visual (doc 18).**
  - Tres propuestas comparables (A, B y C) en los 16 aspectos pedidos, con láminas lado a lado y contraste medido.
  - Dirección elegida por Memo: C sin serif, con vidrio líquido de 1 px y 15 % en gráficos y libro mayor (E2-04).
  - Prototipos aislados en `prototipos/m4/` (generador, capas CSS, capturas y láminas). Sin cambios en la app.
  - Rama `docs/experience-2.0-m4-visual`.

## 26-dic-2026 · M2 y M3

- **M3 · paso 12 · Mapas de viaje emocional (doc 17).**
  - 12 flujos: alta, cuenta, registro, presupuesto, recurrentes, planificación, patrimonio, inversiones, metas, reportes, Asesor y suscripción.
  - Cada mapa cubre 16 dimensiones, con momentos distintivos por logros reales, las reglas transversales y la clasificación de qué se conserva, refina, eleva o extiende. Ningún REBUILD.
  - El backlog suma el grupo F (B-27 a B-44) y marca B-09 como hecho.
  - Sin cambios en la app.

- **M2 · Skills & Tooling cerrado 7/7.** Entraron a `main` con el PR #1155 (merge por rebase, `d84e9cfb`) la gobernanza, las skills, los revisores, la cadena mínima de herramientas y los controles automáticos.
- **M3 · Marco NeuroUX (doc 08 v2):**
  - la postura científica, con su escala de evidencia de A a D;
  - la neurociencia de la satisfacción: error de predicción de la recompensa, querer frente a disfrutar, anticipación de la ganancia y el efecto de las recompensas externas;
  - las cinco palancas de satisfacción, el ciclo de 7 pasos y 16 fichas de 11 puntos;
  - las barandas, el plan de validación, las oportunidades N-1 a N-9 y 50 referencias.
  - También se actualizaron `cartera-neuroux`, `revisor-neuroux`, la regla `neuroux-y-retencion-etica`, `cartera-retention` y el doc 12.
  - Sin cambios en la app.

## 25-dic-2026 · M1

- **Control de calidad automatizado (doc 16).**
  - 4 hooks de Claude Code: guardián de producción, guardián de secretos, revisión al editar y cierre.
  - `scripts/calidad` (texto visible, tokens e información sensible, sobre las líneas agregadas), con `npm run calidad`.
  - En CI: el diff del PR en el check principal, `npm run sim` en el job de migraciones, axe con `wcag22aa` en los 15 specs y chequeo responsivo web y `/m` v2.
  - Casos dorados financieros y guardas de proceso.
  - Sin cambios en el producto.

- **Ecosistema de skills (doc `15`).**
  - 12 skills nuevas en `.claude/skills/cartera-*`, cada una con su documento de apoyo.
  - 3 agentes nuevos: `disenador-principal`, `revisor-neuroux` y `revisor-rendimiento`.
  - 4 agentes ampliados: `revisor-anti-slop`, `revisor-accesibilidad`, `revisor-integridad-financiera` y `qa-visual`, que ahora también hace QA multiplataforma.
  - La tabla «Skills y revisores obligatorios» pasa a la regla de gobernanza.
  - `exp2-recuperar-contexto` y `exp2-gate` quedan conectadas a esa tabla.
  - Sin cambios en el producto.

- Cadena mínima: se quita `@tabler/icons-react` y se instala `@lhci/cli` 0.18.0 con `lighthouserc.json` (informes solo en local). Las herramientas opcionales quedan con disparadores en la regla de gobernanza.

- Auditoría de herramientas (`14`): sin instalaciones. Propone apagar en este repo las estéticas que compiten (H-01, H-02).

- Gobernanza aprobada (`E2-01`).
- `E2-02` decidida: los mockups se refinan, primero en el lienzo y después se portan. Ítem B-26 en M4.
- `E2-03`: M1 pasa a ser la gobernanza de IA. Las etapas siguientes se corren un número (`07`).
- `experience-2.0` rebasada sobre `main` (`fb794c91`, `4281c47e`).
- Directiva maestra en el repo (`13`), las 5 clases definidas y numeración corregida (`02c481ff`).
- Prueba de persistencia en el Mac superada: `CLAUDE.md` y las 4 reglas globales se cargan solos. Se agrega el resumen del estándar de diseño a la regla siempre cargada y se importa `ESTADO.md` desde `CLAUDE.md`. Gate M1 5/5.

## 25-dic-2026 · M0

- **Gobernanza permanente:**
  - `CLAUDE.md` (sección Experience 2.0);
  - `.claude/rules/` (7 reglas);
  - `.claude/skills/` (3 skills);
  - `.claude/agents/` (4 revisores);
  - en `docs/experience-2.0/`: `ESTADO.md`, del `00` al `12` y este changelog;
  - decisiones `E2-01` a `E2-03` en `10-decisions.md`.
- **Auditoría diferencial:** del `01` al `06` en `docs/experience-2.0/`.
- **Fundación:** respaldo verificado, worktree `experience-2.0` y línea base en verde (7.985 pruebas). El detalle está en el proyecto de Claude (`claude/experiencia-2-0-m0-respaldo.md`).
- Sin cambios en la aplicación.
