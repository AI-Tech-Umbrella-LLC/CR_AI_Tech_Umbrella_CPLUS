# 17 · Mapas de viaje emocional de CARTERA+ (M3 · paso 12)

Para cada flujo principal que **ya existe**, este documento cuenta qué busca la persona, qué siente y qué la frena. Sobre eso define el cambio mínimo que deja satisfacción por un **logro real**.

Se apoya en:
- el Marco NeuroUX (doc 08): las fichas 3.1 a 3.16, las palancas de satisfacción de la sección 1.1, las barandas y la validación;
- el inventario (03) y la paridad (04);
- el código en `main` al 26-dic.

No cambia la app. Cada mejora es una hipótesis que se valida antes y después de construirla (doc 08, sección 5).

## Cómo leer cada mapa

- **Estado emocional y ansiedad:** son hipótesis de diseño. Salen de la literatura citada en el doc 08 (efecto avestruz [R34], carga [R1], autoeficacia [R20]) y de lo que muestra el producto. Las primeras pruebas moderadas tienen que confirmarlas.
- **Mejoras mínimas:** el cambio más chico que mueve la emoción deseada. Llevan la ficha del doc 08 entre paréntesis.
- **Momento distintivo:** un momento de satisfacción por un logro real, proporcional a ese logro y verdadero. **No** se usa confeti, ni insignias, ni puntos, ni celebraciones por actividad.
- **Clase:** PRESERVE, REFINE, ELEVATE, REBUILD o EXTEND, según la gobernanza. Ningún mapa propone REBUILD.

Las reglas que valen para todos los mapas están en la sección 13.

---

## 1. Primer ingreso y activación

Landing → crear cuenta o entrar → bienvenida → Hoy sin datos → primer «Libre para gastar» real.

| | |
|---|---|
| Intención | «Quiero ordenar mi plata sin que me cueste mucho» o «quiero saber si esto me sirve» |
| Modelo mental | Apps de banco y de presupuesto: cargar cuentas y ver gráficos. Espera resultados rápido y desconfía de dar datos |
| Estado emocional | Curiosidad con cautela y algo de vergüenza por el desorden propio |
| Ansiedad posible | «¿Mis datos están seguros?», «¿cuánto me va a costar?», «¿me va a juzgar?», «¿cuánto trabajo es configurar esto?» |
| Esfuerzo cognitivo | Alto al principio: decidir el método de acceso, entender los 4 asistentes y el perfil de 11 pasos |
| Fricción actual | - Alta y restablecer siguen en el kit anterior (E-04).<br>- `/bienvenida` no está en v2 (B-24).<br>- Configurar muestra 4 asistentes a la vez (Hick, 3.4).<br>- Entre el alta y el primer valor real hay muchos pasos |
| Fortalezas actuales | - Acceso v2 con Apple, Google, correo y Face ID.<br>- Hoy sin datos dice qué falta.<br>- La landing v3 cuenta la promesa con honestidad (territorio de marca) |
| Emoción deseada | **Alivio y claridad:** «esto es para mí, y ya veo algo útil» |
| Mejoras mínimas | 1. Un solo «siguiente paso» en Hoy sin datos, en el orden que da valor más rápido (3.4, 3.14).<br>2. La bienvenida explica qué se guarda y qué no, en 2 líneas con un «?» (3.16, 3.14).<br>3. El primer asistente lleva directo al primer «Libre para gastar»; el resto queda como «Seguir configurando» (3.8).<br>4. Portar alta y restablecer a v2 (B-14) |
| Respuesta con sentido | Al terminar el primer asistente: «Ya sabés cuánto podés gastar este mes», con la cifra real |
| Personalización | El orden de los asistentes según el perfil (sueldo fijo o variable, deudas sí o no) y el saludo con el nombre |
| Momento distintivo | **El primer «Libre para gastar» con datos reales.** La cifra aparece con su veredicto y una línea: «Esto es lo que te queda para el mes, ya contando tus compromisos». Es el primer valor real (anticipación + logro) |
| Accesibilidad | Autenticación accesible (WCAG 3.3.8: Apple, Google, enlace o Face ID, sin pruebas cognitivas), foco en el primer campo, errores en texto y zoom permitido en el acceso (decisión pendiente, doc 14) |
| Escritorio | Acceso a dos columnas (ya existe) y, en Hoy, el «siguiente paso» como tarjeta principal de la columna |
| Móvil | Un paso por pantalla, permisos nativos (push, Face ID) pedidos solo cuando aportan, nunca al abrir |
| Validación | - Tiempo al primer valor y tasa de activación (doc 12).<br>- Prueba moderada con 5 personas nuevas («crear cuenta y saber cuánto podés gastar»).<br>- SEQ al final.<br>- Baranda: abandono del alta |
| Clase | **ELEVATE**: alta, restablecer y bienvenida a v2. **REFINE**: Hoy sin datos. **PRESERVE**: acceso v2 |

## 2. Configuración de la cuenta

Cuenta → moneda, avisos, apariencia, seguridad, hogar, ingesta, exportar y borrar.

| | |
|---|---|
| Intención | Ajustar la app a mi vida: moneda, avisos, quién más usa la cuenta y cómo entran mis movimientos |
| Modelo mental | Los «Ajustes» de iOS y Android: una lista agrupada y predecible |
| Estado emocional | Neutro, que se vuelve incómodo si algo no se encuentra |
| Ansiedad posible | Seguridad y privacidad («¿quién ve mis datos?», «¿cómo borro todo?»), y miedo a romper algo al cambiar la moneda |
| Esfuerzo cognitivo | Bajo en v2. Alto al saltar al kit anterior para hogar, ingesta, Wallet, bloqueo, memoria, contraseña y borrado |
| Fricción actual | - Dos generaciones visuales en la misma tarea (E-03, B-19).<br>- La moneda de visualización está en local (B-01) |
| Fortalezas actuales | - Cuenta v2 con moneda, avisos, exportar y apariencia, al estilo del mockup.<br>- «Según el sistema» primero en la apariencia.<br>- Los avisos ya dicen cuántos están prendidos |
| Emoción deseada | **Control y tranquilidad:** «sé dónde está todo y puedo cambiarlo» |
| Mejoras mínimas | 1. Llevar a v2 todo lo que falta, agrupado igual que en los Ajustes del sistema (3.6, 3.15; B-19).<br>2. Cada ajuste dice su efecto en una línea antes de cambiarlo (3.10).<br>3. «Borrar cuenta» se encuentra, con su efecto y sin vergüenza (3.11, barandas) |
| Respuesta con sentido | Al cambiar la moneda: «Ahora ves todo en dólares. Tus montos se guardan en su moneda original» |
| Personalización | Avisos por tipo (ritmo, vencimientos, Asesor), con frecuencia y horario de silencio propios |
| Momento distintivo | Ninguno a propósito: aquí el éxito es que no haga falta pensar. La satisfacción es el **control** |
| Accesibilidad | Interruptores con nombre y estado (`aria-pressed`), objetivos de 44 px y lectura completa con VoiceOver y TalkBack |
| Escritorio | Lista a la izquierda y detalle a la derecha, como en las preferencias del sistema |
| Móvil | Lista agrupada con hojas de detalle y Face ID para lo sensible (contraseña, borrar) |
| Validación | - Prueba de árbol («¿dónde cambiás la moneda?», «¿dónde apagás los avisos?»).<br>- Éxito sin ayuda.<br>- Baranda: tickets de soporte sobre ajustes |
| Clase | **ELEVATE**: lo que sigue en el kit anterior. **PRESERVE**: Cuenta v2 |

## 3. Registro de movimientos

El «+» → Registrar (gasto, ingreso o traslado). También entran por correo, por el atajo de Wallet, por el escaneo en el Asesor y por «Por revisar».

| | |
|---|---|
| Intención | «Que quede anotado ya, sin pensar» o «saber si este gasto me deja bien» |
| Modelo mental | La calculadora, la nota rápida o el comprobante del banco |
| Estado emocional | Apuro y algo de culpa si el gasto no estaba planeado |
| Ansiedad posible | Equivocarse de monto o de sobre, registrar dos veces y «¿se guardó?» |
| Esfuerzo cognitivo | Medio: monto, sobre, medio y fecha. El sobre se elige cada vez (decisión `f37f9851`, para evitar errores) |
| Fricción actual | - Sin sugerencias de sobre destacadas: todo se busca.<br>- Deshacer existe en pocos lugares (B-22).<br>- `parseMonto("2 mil")` da 2 (F-2).<br>- Importar el estado de cuenta no se ofrece desde Registrar (B-15) |
| Fortalezas actuales | - Teclado propio con monto en `MoneyField`.<br>- Vibración con el «ok» del servidor.<br>- Aviso completo al guardar.<br>- Cada píldora dice qué dato es.<br>- Guarda de duplicados.<br>- Ingesta por correo de 5 bancos, atajo de Wallet, escaneo de recibos y «Hoy no gasté» |
| Emoción deseada | **Ligereza y certeza:** «listo, quedó bien, y sé cómo voy» |
| Mejoras mínimas | 1. Los 3 sobres más probables primero y destacados, elegidos con un toque, sin preselección (3.3, 3.4; N-2).<br>2. Al guardar, el aviso dice el efecto: «Gasto guardado en Súper · te quedan ₡42.000 · Deshacer» (3.12, 3.9).<br>3. Corregir F-2 (3.13; N-1).<br>4. «Importar estado de cuenta» desde Registrar (B-15) |
| Respuesta con sentido | Lo que queda del sobre y del «Libre para gastar», al instante y con la cifra que rueda |
| Personalización | Sugerencias por comercio, hora y día; el medio más usado por comercio; montos recientes |
| Momento distintivo | **«Hoy no gasté»** confirmado con su efecto real: «Tu día suma ₡12.000 al ritmo». Es una sorpresa positiva verdadera, y la vibración ya existe |
| Accesibilidad | El teclado propio necesita alternativa con el teclado del sistema y lector de pantalla. Monto anunciado con su moneda. Foco que no queda tapado por el teclado (resuelto en `4dd769aa`) |
| Escritorio | Hoja con atajos: números directos, Tab entre campos y Enter guarda. Pegar el monto desde el portapapeles |
| Móvil | El «+» en la zona del pulgar, el teclado numérico propio y la vibración con el «ok» |
| Validación | - E2E con toques por registro (de unos 5 a 3).<br>- Eventos `registro_guardado` (`con_sugerencia`, `editado_despues`) y `deshacer`.<br>- Duplicados por cada 100.<br>- Baranda: ediciones del sobre en los 5 minutos siguientes |
| Clase | **REFINE**: sugerencias y aviso con efecto. **EXTEND**: importar y deshacer. **PRESERVE**: teclado, vibración y guardas |

## 4. Presupuesto (sobres y «Libre para gastar»)

Hoy → Flujo · Gastos → Sobre → ajustar o balancear.

| | |
|---|---|
| Intención | «¿Puedo gastar en esto?» y «¿cómo voy este mes?» |
| Modelo mental | Sobres de efectivo: cada colón tiene un destino (contabilidad mental [R35]) |
| Estado emocional | Tranquilidad si voy bien; tensión y ganas de no mirar si me pasé (efecto avestruz) |
| Ansiedad posible | Pasarse, no entender de dónde sale «Libre para gastar» y sentirse juzgado |
| Esfuerzo cognitivo | Bajo para leer el estado y medio para reacomodar sobres |
| Fricción actual | - La fórmula de «Libre para gastar» no está a un toque en todas partes (3.14).<br>- El texto de los sobres pasados puede sonar a reproche (3.16).<br>- Altas, bajas y copiar el mes siguen en el kit anterior (B-16) |
| Fortalezas actuales | - «Libre para gastar» con veredicto y ritmo del mes explorable.<br>- Mapa de sobres.<br>- Ajustar y balancear con «Así quedan los dos sobres» y deshacer.<br>- «Repartido. Cada colón tiene un destino.» |
| Emoción deseada | **Confianza y criterio:** «sé cuánto puedo gastar y qué hacer si me paso» |
| Mejoras mínimas | 1. Fórmula a un toque (?) en toda cifra principal (3.14, 3.1).<br>2. Sobre pasado: «Pasaste Ocio por ₡8.500. Podés moverlo desde Ahorro», con «Mover» al lado (3.16, 3.11).<br>3. Altas de sobres en hoja (B-16) |
| Respuesta con sentido | El ritmo se mueve al ajustar y la vista previa muestra cómo queda cada sobre |
| Personalización | El ritmo ideal según los días de cobro (`fraccionIdealPorDia` ya los usa) y sobres sugeridos según el perfil |
| Momento distintivo | **El mes cerrado por debajo del ritmo:** «Cerraste marzo ₡38.000 por debajo de lo previsto. ¿Lo mandás a tu meta?» Es un logro real con una acción con sentido |
| Accesibilidad | El ritmo explorable con toque y con teclado (WCAG 2.5.7), el veredicto en texto además del color (1.4.1) y los gráficos con resumen accesible |
| Escritorio | Sobres en grilla con hover que muestra lo gastado y lo que queda; balancear arrastrando con alternativa por botón |
| Móvil | Lista de sobres, deslizar para ajustar y la hoja con vista previa |
| Validación | - Prueba de comprensión («¿cuánto podés gastar hoy?», «¿qué hacés si te pasaste?»).<br>- Acciones dentro de las 24 h siguientes a pasarse.<br>- Baranda: aperturas al día siguiente y avisos apagados |
| Clase | **PRESERVE**: el núcleo de sobres y el ritmo. **REFINE**: la fórmula y el tono. **ELEVATE**: las altas |

## 5. Gastos recurrentes y compromisos

Flujo · Recurrentes → el mes de un vistazo → lo que falta → los cargos que se repiten.

| | |
|---|---|
| Intención | «Que no se me pase ningún pago» y «saber cuánto ya está comprometido» |
| Modelo mental | El calendario de pagos o la lista de débitos automáticos del banco |
| Estado emocional | Preocupación latente por los vencimientos, y alivio al ver todo junto |
| Ansiedad posible | Olvidos, cargos sorpresa y suscripciones que ya no se usan |
| Esfuerzo cognitivo | Bajo para ver y medio para sumar lo detectado |
| Fricción actual | - Las plantillas siguen en el kit anterior.<br>- Los cargos que se repiten no muestran cuánto suman al año |
| Fortalezas actuales | - Comprometido del mes, el mes de un vistazo y lo que falta.<br>- Detección de cargos que se repiten («Un cargo se repite · Sumar»).<br>- Sumar y quitar con deshacer.<br>- Avisos de vencimientos |
| Emoción deseada | **Previsibilidad:** «no me va a sorprender nada este mes» |
| Mejoras mínimas | 1. Cada cargo detectado muestra cuánto cuesta al año: «₡7.900 al mes son ₡94.800 al año» (anticipación de la ganancia, 3.10).<br>2. «Pagado» marcado al llegar el movimiento, con su fecha (3.12).<br>3. Plantillas en v2 (B-18) |
| Respuesta con sentido | «Te quedan 2 pagos este mes: ₡85.000» se actualiza con cada pago |
| Personalización | El orden por fecha según el cobro de la persona; avisos a los días que ella elija |
| Momento distintivo | **Encontrar una suscripción olvidada:** «Dejaste de pagar ₡94.800 al año». Se muestra solo cuando la persona la quitó y el cargo efectivamente dejó de llegar: es un ahorro verificable |
| Accesibilidad | El calendario con alternativa en lista y las fechas en texto completo |
| Escritorio | Calendario mensual con la lista al lado |
| Móvil | Lista por fecha y deslizar para marcar o quitar |
| Validación | - Cargos detectados sumados o descartados, y vencimientos sin pagar a tiempo (antes y después).<br>- Baranda: falsos positivos descartados |
| Clase | **PRESERVE**: la detección y la vista del mes. **REFINE**: el costo anual y «pagado». **ELEVATE**: las plantillas |

## 6. Planificación financiera

Hoy · Acciones (por impacto), perfil financiero, Libertad («estilo de vida deseado»), «Mis gastos del año».

| | |
|---|---|
| Intención | «¿Qué hago primero?» y «¿voy bien a largo plazo?» |
| Modelo mental | La conversación con un asesor o la lista de tareas |
| Estado emocional | Ilusión con abrumo: hay mucho por hacer y no se sabe por dónde empezar |
| Ansiedad posible | «Voy tarde», «nunca voy a llegar», y la parálisis ante tantas opciones |
| Esfuerzo cognitivo | Alto: el perfil financiero tiene 11 pasos, hay varias metas a la vez y horizontes largos |
| Fricción actual | - El perfil financiero sigue en el kit anterior (B-12).<br>- Las acciones no dicen siempre cuánto mueven.<br>- Libertad muestra un año lejano que puede desanimar |
| Fortalezas actuales | - Acciones ordenadas por impacto, con hecho, posponer y descartar.<br>- Libertad con el año de llegada y el camino.<br>- «Mis gastos del año» en Fondos |
| Emoción deseada | **Dirección y esperanza realista:** «sé cuál es mi próximo paso y por qué importa» |
| Mejoras mínimas | 1. Una sola acción principal en Hoy, con su efecto en palabras: «Pagar ₡30.000 extra a la Promérica te ahorra ₡46.000» (3.4, 3.10).<br>2. En Libertad, el próximo hito cercano antes que el año final (3.8).<br>3. Perfil financiero v2 en pasos cortos, con «Saltar por ahora» (3.14, 3.11; B-12) |
| Respuesta con sentido | Marcar una acción como hecha muestra qué cambió: «Tu colchón pasó de 1,2 a 1,5 meses» |
| Personalización | Acciones según el perfil (fase de estabilización o de crecimiento) y el tono según la etapa |
| Momento distintivo | **El año de libertad que se adelanta:** «Con lo que hiciste este trimestre, llegás en 2054, tres años antes». Solo si el cálculo es real |
| Accesibilidad | Las acciones con su impacto en texto, la proyección de Libertad con un resumen accesible y lo proyectado distinguido por algo más que el color |
| Escritorio | Acciones y Libertad lado a lado, con el detalle de cada acción en una hoja |
| Móvil | Una acción principal en Hoy y las demás en «Mis acciones» |
| Validación | - Acciones hechas por semana (métrica norte).<br>- Comprensión de Libertad («¿cuándo llegás?» y «¿qué te acerca?»).<br>- Baranda: acciones descartadas en serie y la pregunta de tranquilidad |
| Clase | **PRESERVE**: las acciones por impacto. **REFINE**: el efecto en palabras y el hito cercano. **ELEVATE**: el perfil financiero |

## 7. Patrimonio

Resumen (neto, cómo creció, de qué está hecho), protección e indicadores.

| | |
|---|---|
| Intención | «¿Cuánto tengo de verdad?» y «¿estoy protegido?» |
| Modelo mental | El estado de cuenta del banco o un balance |
| Estado emocional | Orgullo si crece; desánimo si el neto es negativo o baja |
| Ansiedad posible | Un neto negativo, no entender la diferencia entre activos y liquidez, y desconfiar de valuaciones estimadas |
| Esfuerzo cognitivo | Medio: muchas cifras y conceptos (activo, pasivo, neto, meses de aguante) |
| Fricción actual | - Grillas de 4 KPI en la versión anterior (3.2).<br>- El «+» tapa la leyenda y la pantalla dice «Lo que tienes», con tuteo (F-12).<br>- Las altas de activos y pasivos están en el kit anterior (B-17) |
| Fortalezas actuales | - Neto con su variación, cómo creció y composición.<br>- Valor de un activo editable.<br>- Protección con meses de aguante.<br>- Indicadores con «qué significa para vos» |
| Emoción deseada | **Perspectiva y orgullo sereno:** «veo mi avance real, aunque sea lento» |
| Mejoras mínimas | 1. Neto con su tendencia de 6 meses en palabras: «subió ₡1,2 M desde junio» (3.1, 3.8).<br>2. Corregir F-12: zona del pulgar libre y voseo (3.5).<br>3. Lo estimado se rotula: «valor estimado al 31 de agosto» (3.7).<br>4. Altas en hoja (B-17) |
| Respuesta con sentido | Al actualizar el valor de un activo, el neto se recalcula con su diferencia |
| Personalización | Si el neto es negativo, se muestra primero el avance de las deudas (lo que sí mejora) y no solo la cifra |
| Momento distintivo | **El neto que pasa de negativo a positivo:** un momento propio, con el nombre del logro. Es uno de los hitos más fuertes y escasos |
| Accesibilidad | Los gráficos con resumen y con estado en texto, la proyección distinguida por el trazo y la composición también en lista |
| Escritorio | Columnas: el neto y su curva a la izquierda; composición y protección a la derecha |
| Móvil | El neto arriba y lo demás en pestañas (Resumen, Protección, Indicadores) |
| Validación | - Comprensión («¿cuánto tenés?», «¿cuánto es estimado?»).<br>- Baranda: tranquilidad y aperturas después de ver un neto negativo |
| Clase | **PRESERVE**: el núcleo. **REFINE**: la tendencia en palabras, F-12 y los rótulos. **ELEVATE**: las altas |

## 8. Inversiones

Valor contra aportes, en qué está, aporte a una posición, monitor de fondos y detalle de una posición.

| | |
|---|---|
| Intención | «¿Me está rindiendo?» y «¿cuánto puse y cuánto vale?» |
| Modelo mental | El estado del puesto de bolsa o la app del fondo |
| Estado emocional | Curiosidad, que se vuelve ansiedad cuando el mercado baja |
| Ansiedad posible | Pérdidas visibles, decidir por el corto plazo y desconfiar de precios con demora |
| Esfuerzo cognitivo | Medio-alto: rendimiento, aportes, monedas y dividendos |
| Fricción actual | - El detalle de una posición, la venta, los dividendos y las alertas siguen en el kit anterior.<br>- El monitor de fondos y adelantar cuotas están en local (B-01) |
| Fortalezas actuales | - Valor contra aportes.<br>- Aporte a una posición en v2.<br>- Rendimiento periódico con retención calculada (casos dorados) |
| Emoción deseada | **Calma de largo plazo:** «sé lo que tengo y no tengo que mirarlo todos los días» |
| Mejoras mínimas | 1. Mostrar el rendimiento del período que importa a la persona y el acumulado; el diario no se muestra primero (3.16, avestruz).<br>2. Precios con su fecha y fuente: «precio al cierre del 24-dic» (3.13).<br>3. Detalle de posición en v2 (B-17) |
| Respuesta con sentido | Al aportar: «Tu posición en el fondo X subió a ₡2,9 M (aportes: ₡2,5 M)» |
| Personalización | La moneda de visualización (B-01) y el período por defecto elegido por la persona |
| Momento distintivo | **El primer dividendo o interés cobrado:** «Tus inversiones te pagaron ₡42.500 este trimestre». Es un ingreso real, y anticipa el camino a la libertad |
| Accesibilidad | Ganancia y pérdida con signo y texto (no solo verde o rojo) y tablas con encabezados |
| Escritorio | Tabla de posiciones con hover y el detalle en un panel |
| Móvil | Lista de posiciones y el detalle en una hoja |
| Validación | - Comprensión («¿cuánto ganaste en total?»).<br>- Aperturas diarias en días de baja: no deberían subir, porque el objetivo es la calma.<br>- Baranda: ventas impulsivas, si se registran |
| Clase | **PRESERVE**: valor contra aportes. **REFINE**: el período y las fuentes. **ELEVATE**: el detalle. **EXTEND**: subir el monitor (B-01) |

## 9. Metas financieras

Planes · Metas: anillo, «llegás en…», simulador, aportar, retirar y corregir.

| | |
|---|---|
| Intención | «Juntar para algo que me importa» y «saber cuándo llego» |
| Modelo mental | La alcancía o la cuenta de ahorro con un nombre |
| Estado emocional | Ilusión, que se vuelve desánimo si la meta no se mueve |
| Ansiedad posible | No llegar, retirar y «perder el avance», y metas que compiten entre sí |
| Esfuerzo cognitivo | Bajo para aportar y medio para crear la meta (hoy en el kit anterior) |
| Fricción actual | - Crear y editar una meta está en el kit anterior (B-16).<br>- Antes de aportar no se ve cuánto adelanta la fecha |
| Fortalezas actuales | - Anillo por meta, «llegás en…», simulador.<br>- Aportar, retirar y corregir en hoja |
| Emoción deseada | **Ilusión con avance:** «cada aporte me acerca, y lo veo» |
| Mejoras mínimas | 1. La fecha que adelanta el aporte, antes de confirmar (3.8, 3.10; N-3).<br>2. Hitos reales al 25, 50 y 75 %, sobrios (3.8).<br>3. Retirar sin culpa: se muestra el nuevo «llegás en…» sin reproche (3.16).<br>4. Crear la meta en hoja (B-16) |
| Respuesta con sentido | El anillo avanza al guardar, aparece la fecha nueva y vibra con el «ok» |
| Personalización | El aporte sugerido según «Libre para gastar» y el ritmo, y la imagen o el ícono de la meta elegidos por la persona |
| Momento distintivo | **La meta cumplida:** un momento propio, de una sola vez, que nombra la meta y cuánto tardó, con la opción de compartir si la persona quiere. Es proporcional: el logro más claro de la app |
| Accesibilidad | El anillo con porcentaje y cifras en texto; los hitos anunciados por el lector de pantalla con `aria-live` |
| Escritorio | Tarjetas de metas con el simulador al lado |
| Móvil | Lista de anillos y la hoja de aportar con la vista previa |
| Validación | - Aportes sobre el sugerido y metas cumplidas por trimestre.<br>- Baranda: retiros en los 30 días siguientes y la pregunta de tranquilidad |
| Clase | **PRESERVE**: el anillo y «llegás en…». **REFINE**: la vista previa, los hitos y el retiro. **ELEVATE**: crear meta |

## 10. Reportes y cierre del mes

Hoy · Progreso (ahorro de 6 meses, cierres), «Mis gastos del año», el correo semanal, exportar e indicadores.

| | |
|---|---|
| Intención | «¿Cómo me fue?», «¿en qué se me va la plata?» y «quiero los datos para otra cosa» |
| Modelo mental | El estado de cuenta mensual o el resumen anual del banco |
| Estado emocional | Expectativa con temor a la mala noticia |
| Ansiedad posible | Descubrir que se gastó de más y no entender los gráficos |
| Esfuerzo cognitivo | Medio-alto: gráficos, comparaciones y períodos |
| Fricción actual | - El cierre de mes no es un ritual visible en v2 (pico-final, 3.9).<br>- Los reportes están repartidos en varios lugares |
| Fortalezas actuales | - Progreso con ahorro de 6 meses y cierres.<br>- «Mis gastos del año».<br>- Correo semanal.<br>- Exportar desde Cuenta.<br>- Gráficos explorables con resumen accesible |
| Emoción deseada | **Comprensión y logro:** «entiendo cómo me fue y qué cambio el mes que viene» |
| Mejoras mínimas | 1. Cierre de mes como ritual corto, en 3 pantallas: lo que salió bien, lo que se movió y qué ajustar (3.9, 3.16).<br>2. Cada gráfico lleva una frase con su conclusión (3.1).<br>3. Un punto de entrada único: «Reportes» en Progreso (3.15) |
| Respuesta con sentido | Al cerrar: «Marzo cerrado. Ahorraste ₡85.000 y la tarjeta bajó a ₡310.000. Planificar abril» |
| Personalización | La comparación contra el mes propio y contra el plan, nunca contra otras personas |
| Momento distintivo | **El cierre del primer mes en positivo**, y el resumen anual en diciembre («tu año en CARTERA+»), con avances reales: deudas pagadas, metas y neto. Sobrio y sin comparaciones |
| Accesibilidad | Cada gráfico con su tabla o resumen equivalente, contrastes medidos y navegación con teclado |
| Escritorio | El cierre en un panel de dos columnas y exportar a CSV o PDF |
| Móvil | El cierre en 3 hojas que se recorren con un deslizamiento y botones |
| Validación | - Cierres hechos por mes, SEQ del cierre y comprensión de un gráfico.<br>- Baranda: tranquilidad y avisos apagados después del cierre |
| Clase | **PRESERVE**: los gráficos explorables y Progreso. **EXTEND**: el ritual de cierre y el resumen anual (pantallas nuevas sobre datos que ya existen). **REFINE**: la frase de conclusión |

## 11. Asesor de IA (My Agent C+)

Chat con contexto, tarjetas editables, «Basado en», escaneo de recibos y la memoria.

| | |
|---|---|
| Intención | «Preguntar sin vergüenza», «que me diga qué hacer» y «registrar hablando o con una foto» |
| Modelo mental | Un asesor financiero o ChatGPT |
| Estado emocional | Esperanza y algo de desconfianza («¿esto sabe de mis números?») |
| Ansiedad posible | Respuestas genéricas o equivocadas, la privacidad de lo que cuento y el límite de consultas del plan |
| Esfuerzo cognitivo | Bajo para preguntar. Medio para juzgar si la respuesta es confiable |
| Fricción actual | - Las consultas restantes no siempre se ven antes de quedarse sin ellas.<br>- La memoria y la privacidad están en Cuenta del kit anterior |
| Fortalezas actuales | - Respuestas con «Basado en» y las etiquetas del mockup.<br>- Tarjetas editables antes de guardar.<br>- Escaneo de recibos con la fecha día/mes/año (`f1e90f51`).<br>- El Asesor propone y la persona decide |
| Emoción deseada | **Acompañamiento con criterio:** «me entiende, me explica y yo decido» |
| Mejoras mínimas | 1. Cada respuesta con número dice de dónde sale («Basado en tus gastos de marzo»), lo que ya existe, y cuándo es una estimación (3.1, 3.7).<br>2. Consultas restantes visibles con anticipación y sin alarma (3.11).<br>3. Sugerencias de pregunta según el momento: el cierre de mes, un sobre pasado (3.3) |
| Respuesta con sentido | Una tarjeta editable que, al guardar, muestra su efecto en el plan |
| Personalización | La memoria del Asesor (lo que la persona contó) visible y editable, y el tono según la etapa |
| Momento distintivo | **El Asesor encuentra algo que ahorra plata de verdad**: un cargo repetido, una tasa más alta, un sobre que siempre sobra. La persona decide y ve el ahorro |
| Accesibilidad | Mensajes anunciados con `aria-live`, foco gestionado, la cámara con alternativa de archivo y el texto ampliable |
| Escritorio | Chat a la derecha con el contexto (la pantalla actual) a la izquierda |
| Móvil | Chat a pantalla completa, la cámara para recibos y tarjetas en hoja |
| Validación | - Tarjetas aceptadas y editadas.<br>- Preguntas por tema (identificador de catálogo).<br>- Calidad del asesor (charter del proyecto).<br>- Baranda: respuestas marcadas como erróneas y quejas |
| Clase | **PRESERVE**: «Basado en» y las tarjetas. **REFINE**: el contador de consultas y las sugerencias. **ELEVATE**: memoria y privacidad en v2 (B-19) |

## 12. Gestión de la suscripción

Mi plan, cambio de plan, paywall de Crecimiento, restaurar compras y código. Por plataforma: Stripe en la web, App Store en iOS y Play en Android.

| | |
|---|---|
| Intención | «¿Qué incluye mi plan?», «¿vale la pena subir?» y «quiero cancelar o cambiar» |
| Modelo mental | Las suscripciones de App Store, Play o Netflix |
| Estado emocional | Cautela con el gasto; frustración si cancelar es difícil |
| Ansiedad posible | Cobros sorpresa, renovación automática y perder datos al bajar de plan |
| Esfuerzo cognitivo | Medio: comparar los planes Esencial+, Pro+ y Max+ y entender la facturación por tienda |
| Fricción actual | - Mi plan y el paywall siguen en el kit anterior (B-13).<br>- Android está en borrador.<br>- La web sin plan ya lleva a los planes (`551a7d66`) |
| Fortalezas actuales | - Precios desde `plan.ts`.<br>- Bajada programada y regla de orfandad documentadas.<br>- Restaurar compras.<br>- El plan heredado nunca dice «no se renueva» |
| Emoción deseada | **Confianza y justicia:** «sé qué pago, por qué, y puedo cambiarlo cuando quiera» |
| Mejoras mínimas | 1. Mi plan muestra lo que se usó del plan, como las consultas del Asesor, y la próxima fecha de cobro (3.1).<br>2. El paywall explica el valor con datos de la persona («el Asesor te ayudó a…»), sin urgencia (barandas).<br>3. Cancelar o bajar se encuentra igual de fácil que subir (3.5, 3.11; B-13) |
| Respuesta con sentido | Al cambiar de plan: qué cambia, desde cuándo y qué pasa con los datos |
| Personalización | El plan sugerido según el uso real, con honestidad: si Esencial+ le alcanza, se dice |
| Momento distintivo | Ninguno comercial. **La honestidad:** «Con tu uso, Esencial+ te alcanza». La confianza es la satisfacción |
| Accesibilidad | La comparación de planes en tabla real, los precios con su moneda y período y los botones con nombre completo |
| Escritorio | Tabla comparativa y Stripe en el portal |
| Móvil | Tarjetas por plan y la compra nativa (RevenueCat) |
| Validación | - Conversión con baranda: cancelaciones en 30 días, reembolsos y quejas.<br>- Prueba de «cancelar tu plan» (éxito sin ayuda) |
| Clase | **ELEVATE**: Mi plan y paywall en v2. **PRESERVE**: la lógica de planes y tiendas (zona protegida) |

---

## 13. Reglas transversales

- **Satisfacción por logros reales.** Los momentos distintivos de arriba son la lista cerrada para la etapa siguiente. Cada uno nombra el logro, es proporcional y aparece **una vez por logro**. Nada de confeti, insignias, puntos, rachas ni celebraciones por actividad.
- **Menos memoria, más reconocimiento:**
  - la misma acción, con el mismo nombre, en el mismo lugar;
  - la hoja inferior para editar en todos los núcleos;
  - el «+» siempre en el mismo lugar;
  - deshacer siempre en el aviso;
  - la fórmula siempre detrás del «?».
- **Tono:** voseo, sin culpa y con la acción al lado de toda mala noticia (efecto avestruz).
- **Accesibilidad:** WCAG 2.2 AA como piso (doc 16) y nada que dependa solo del color, del hover o de un gesto.
- **Paridad:** cada mejora se diseña para escritorio y para el teléfono a la vez (`cartera-cross-platform`).

## 14. Qué se conserva, refina, eleva, reconstruye o extiende

| Clase | Patrones |
|---|---|
| **PRESERVE** | - «Libre para gastar» con veredicto y ritmo.<br>- Los sobres y «Así quedan…».<br>- Registrar v2 con teclado, vibración con el «ok» y aviso completo.<br>- «Hoy no gasté».<br>- La detección de cargos repetidos.<br>- Acciones por impacto.<br>- El anillo con «llegás en…».<br>- El Asesor con «Basado en» y tarjetas editables.<br>- Los gráficos explorables accesibles.<br>- El acceso v2.<br>- La lógica de planes y tiendas |
| **REFINE** | - La fórmula a un toque.<br>- El tono de los estados negativos.<br>- Sugerencias destacadas sin preselección.<br>- Aviso al guardar con su efecto.<br>- Costo anual de los cargos.<br>- Hitos de metas.<br>- Tendencia del neto en palabras.<br>- F-12.<br>- Período de las inversiones.<br>- Contador de consultas.<br>- La frase de conclusión en cada gráfico |
| **ELEVATE** | - Alta, restablecer y bienvenida (B-14 y B-24).<br>- Configurar y perfil financiero (B-11 y B-12).<br>- Mi plan y paywall (B-13).<br>- Altas en hoja (B-16 y B-17).<br>- Lo que falta de Cuenta (B-19).<br>- Plantillas y reglas (B-18).<br>- Detalle de una posición |
| **REBUILD** | Ninguno |
| **EXTEND** | - Deshacer en todo lo que mueve dinero (B-22).<br>- Importar desde Registrar (B-15).<br>- El ritual de cierre de mes.<br>- El resumen anual.<br>- Subir el monitor de fondos, adelantar cuotas y la moneda de visualización (B-01).<br>- Eventos del catálogo para medir (N-9) |

## 15. Cómo se validan los mapas

1. **Antes de construir.** Una ronda de prueba moderada con 5 personas confirma o corrige los estados emocionales y las fricciones de los mapas 1, 3, 4 y 9, los de más uso. Con tareas, SEQ y una pregunta abierta: «¿cómo te sentiste?».
2. **Mientras se construye:**
   - revisión del agente `revisor-neuroux` por mapa;
   - E2E con toques y tiempos;
   - axe;
   - el chequeo responsivo.
3. **Después de publicar:**
   - métricas del doc 12 antes y después, por cohorte, siempre con las métricas de baranda;
   - SUS por trimestre.
4. Los resultados se anotan en este documento: cada estado y cada hipótesis queda como confirmada, no confirmada o sin datos suficientes.
