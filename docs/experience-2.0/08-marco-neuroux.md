# 08 · Marco NeuroUX de CARTERA+ (versión 2, M3)

Este documento reúne la psicología cognitiva, la ciencia del comportamiento, la neurociencia de la recompensa (donde tiene respaldo), la interacción persona–computadora y la experiencia financiera para diseñar CARTERA+.

**El objetivo:** que cada persona sienta la satisfacción de avanzar con su plata, y que eso la haga volver contenta. Esa satisfacción se diseña a propósito, con lo que la ciencia sabe sobre cómo el cerebro anticipa, recibe y recuerda una recompensa.

Además de satisfacción, el marco busca cuatro resultados:
- **confianza:** la persona cree en lo que ve;
- **logro:** ve un avance real;
- **seguridad:** sabe qué hacer;
- **comprensión financiera:** entiende su plata.

Las reglas obligatorias están en `.claude/rules/neuroux-y-retencion-etica.md`. Para aplicarlas, la skill `cartera-neuroux`; para revisarlas, el agente `revisor-neuroux`. Este documento da el porqué, el cuánto se sabe y el cómo.

## En una mirada: lo que queremos conseguir

Así lo pidió Memo el 26-dic. Cada fila se cumple con decisiones concretas y se detalla en su ficha.

| Principio | Lo que queremos | Cómo se ve en CARTERA+ | Ficha y mapa |
|---|---|---|---|
| Fluidez cognitiva | Entender los números inmediatamente | Una cifra principal con su veredicto en palabras («vas ₡12.000 por debajo del ritmo») y la fórmula detrás del «?» | 3.1 · mapas 4 y 7 |
| Reconocimiento | Recordar visualmente dónde está cada función | La misma acción, con el mismo nombre, en el mismo lugar en los 5 núcleos: el «+» abajo, editar en la hoja y deshacer en el aviso | 3.3, 3.15 · regla 13 del doc 17 |
| Ley de Fitts | Botones frecuentes fáciles de alcanzar | Lo frecuente en la zona del pulgar, con 44 px o más; lo destructivo, lejos; el «+» que no tapa contenido (F-12) | 3.5 · mapas 3, 7 y 9 |
| Ley de Hick | Evitar menús saturados | Una recomendación principal en Hoy y hasta 5 píldoras; Configurar con un «siguiente paso»; ⌘K para lo infrecuente | 3.4 · mapas 1 y 6 |
| Respuesta inmediata | Respuesta clara al guardar información | Respuesta en menos de 100 ms, vibración con el «ok» del servidor y un aviso con el efecto y deshacer | 3.12 · mapa 3 |
| Autoeficacia | Sentirse capaz de gestionar sus finanzas | La vista previa del efecto antes de confirmar («así quedan…», «ahorrás ₡46.000 en intereses») | 3.10 · mapas 4, 6 y 9 |
| Progreso | Visualizar avances reales | El anillo con «llegás en…», hitos reales, la tendencia del neto en palabras y los momentos distintivos por logros | 3.8 · mapas 7 y 9 |
| Pico-final | Terminar tareas con una sensación satisfactoria | Cada flujo cierra con su resultado y su siguiente paso; el ritual de cierre de mes | 3.9 · mapa 10 |
| Autonomía | Mantener el control sobre los datos | El Asesor propone y la persona decide; «Ahora no» al mismo nivel; avisos que se apagan; nada queda elegido sin que la persona lo elija; exportar y borrar fáciles de encontrar | 3.11 · mapas 2 y 11 |

## 1. Postura científica

**Lo que afirmamos:**
- Hay principios con evidencia empírica sobre cómo las personas perciben, deciden, recuerdan y actúan.
- Aplicarlos con cuidado suele bajar el esfuerzo y los errores.
- Cada aplicación en CARTERA+ es una **hipótesis**, que se mide.

**Lo que sí sabemos de la recompensa, y usamos:** la sección 1.1 lo explica.

**Lo que no afirmamos:**
- Que una pantalla «inyecte» o «libere» dopamina en una cantidad dada. No medimos actividad neuronal, y los estudios de laboratorio no permiten afirmar eso de una pantalla concreta. En los textos para clientes no se promete ningún efecto cerebral.
- Ninguna retención ni cambio de conducta garantizados.
- Que un efecto de laboratorio tenga el mismo tamaño en una app de finanzas personales en Costa Rica.

### 1.1 La neurociencia de la satisfacción: qué dice y cómo la aplicamos

La pregunta es qué hace que una experiencia se sienta gratificante y deje ganas de volver. La neurociencia tiene respuestas sólidas, más útiles que la idea popular de «dar dopamina».

**Lo que hace la dopamina.** La dopamina no es la «molécula del placer». Señala la **diferencia entre lo esperado y lo obtenido** (error de predicción de la recompensa): sube cuando algo sale mejor de lo esperado, se mantiene cuando sale como se esperaba y baja cuando sale peor [R44]. Esa señal ayuda a aprender qué acciones valen la pena.

**Querer y disfrutar son sistemas distintos.** El circuito dopaminérgico tiene más que ver con «querer» (motivación, búsqueda) que con «disfrutar» (el agrado), que depende de otros sistemas [R45, R46]. Las recompensas variables e impredecibles (tragamonedas, notificaciones al azar) agrandan el «querer» sin aumentar el «disfrutar». Así nace el uso compulsivo que no deja satisfacción, y por eso no lo usamos.

**La anticipación de una ganancia también es recompensa.** En estudios con resonancia, anticipar una ganancia de dinero se asocia con más actividad en el núcleo accumbens, una región del sistema de recompensa, y esa anticipación se acompaña de afecto positivo [R47, R48]. Ver de antemano lo que se gana con una acción es gratificante en sí mismo.

**Las recompensas externas pueden apagar la motivación propia.** Pagar o premiar por algo que la persona ya hacía por gusto puede reducir su motivación, y ese efecto se observa también en la actividad cerebral [R49]. Puntos, insignias y premios artificiales tienden a desgastar lo que queremos construir. Los resultados de la gamificación son mixtos y dependen del contexto [R50].

**La satisfacción más duradera viene de sentirse competente y en control** (teoría de la autodeterminación [R22], autoeficacia [R20]) **y de cerrar bien** (pico-final [R17]).

**Cómo se traduce en CARTERA+.** La satisfacción se diseña con cinco palancas, todas atadas a un avance financiero real:

| Palanca | Mecanismo | En CARTERA+ |
|---|---|---|
| **Sorpresa positiva verdadera** | Error de predicción positivo: el resultado es mejor de lo que la persona esperaba | Cuando un aporte o un pago adelanta la fecha: «Con este aporte llegás en abril, un mes antes». Solo cuando es cierto |
| **Anticipación de la ganancia** | La anticipación también es gratificante | Antes de confirmar: «Si pagás ₡30.000 extra, ahorrás ₡46.000 en intereses» |
| **Logro y dominio** | La competencia sostiene la motivación propia | Hitos reales (25, 50 y 75 %, deuda saldada, primer mes cerrado) con un momento propio; el mérito es de la persona («lo lograste vos») |
| **Cierre que se siente** | Pico-final | Cada flujo termina con su resultado. El cierre de mes es un ritual corto con lo que salió bien |
| **Respuesta sensorial inmediata** | La confirmación inmediata refuerza la acción | La cifra rueda, el anillo avanza y el teléfono vibra con el «ok» del servidor, en menos de 100 ms |

**Celebraciones proporcionales.** Lo pequeño (un registro) recibe una confirmación sobria. Lo grande (saldar una deuda, llegar a una meta, el primer mes en positivo) recibe un momento propio: una animación especial de una sola vez, un mensaje que nombra el logro y la opción de compartirlo si la persona quiere. Nunca se celebra la actividad por sí misma ni se usa el azar para generar expectativa.

Así la persona vuelve contenta porque cada visita le deja algo: una buena noticia verdadera, un avance que ve o una tarea cerrada. Si esas palancas funcionan, se va a notar en la retención con sentido, en las preguntas de satisfacción y en las métricas de baranda (sección 4).

### Escala de calidad de la evidencia

| Nivel | Significado |
|---|---|
| A | Robusta: replicada muchas veces, incluso en HCI |
| B | Buena: sólida en su campo de origen, con transferencia a interfaces razonable pero indirecta, o con efectos que dependen del contexto |
| C | Limitada: hallazgos mixtos, dificultades de réplica o pocos estudios aplicados |
| D | Heurística de práctica: consenso profesional, con poca investigación controlada |

Las referencias van entre corchetes, por ejemplo [R1], y están en la sección 7.

## 2. El ciclo positivo de experiencia

El ciclo es de **regreso voluntario**: la persona vuelve porque le sirvió, no porque algo la presiona. Cada paso tiene los principios que lo sostienen, una señal que se puede medir y su versión prohibida.

| Paso | Qué busca | Principios | Ejemplo en CARTERA+ | Señal medible | Prohibido |
|---|---|---|---|---|---|
| 1. Anticipación | Que la persona sepa qué va a encontrar y para qué le sirve | Modelos mentales consistentes, autonomía | «Libre para gastar» siempre en el mismo lugar, al abrir; el aviso diario del ritmo dice el dato, no «entrá ya» | Avisos abiertos que terminan en una acción del plan | Avisos sin dato, conteos regresivos, «te estás perdiendo algo» |
| 2. Fluidez cognitiva | Entender en segundos | Fluidez, carga, Gestalt, divulgación progresiva | Una cifra con su veredicto en palabras; el detalle en la hoja | Tiempo hasta la primera acción; respuestas correctas a «¿cuánto podés gastar hoy?» en pruebas | Cifras sin contexto, jerga, grillas de KPI |
| 3. Acción sin esfuerzo | Que hacer lo correcto cueste poco | Hick, Fitts, Jakob, reconocer antes que recordar | Registrar con la fecha de hoy ya puesta y los sobres y medios probables destacados primero, a un toque (sin preselección) | Toques y tiempo por registro; abandono del formulario | Atajos que deciden por la persona sin mostrarlo |
| 4. Resultado financiero con sentido | Que la acción mueva algo real | Progreso hacia la meta, autoeficacia | El aporte mueve el anillo de la meta y recalcula «llegás en…» | Acciones del plan por semana (métrica norte) | Puntos, insignias o niveles sin correlato financiero |
| 5. Respuesta inmediata | Saber al instante que funcionó | Respuesta inmediata, prevención de errores | Respuesta en menos de 100 ms, la cifra rueda y vibra con el «ok»; deshacer a mano | Errores, duplicados y deshacer por cada 100 registros | Animaciones que demoran, falsos «guardado» antes del servidor |
| 6. Recuerdo positivo | Que el cierre deje una sensación de logro y claridad | Pico-final, asociaciones positivas | «Repartido. Cada colón tiene un destino.»; el cierre de mes como ritual corto | Pregunta breve y opcional después de un hito (SEQ, confianza) | Confeti, celebrar que abrió la app, comparar contra otros |
| 7. Regreso voluntario | Que vuelva cuando le sirve | Autonomía, autoeficacia | Avisos útiles, con frecuencia máxima y que se apagan; resumen semanal opcional | Retención por cohorte en semanas 1, 4 y 12, junto con la tasa de avisos apagados | Rachas que castigan, culpa, recompensas variables, ocultar cómo darse de baja |

**Regla del ciclo:** si un paso solo se sostiene con un patrón prohibido, el paso se rediseña. El patrón no se usa.

## 3. Fichas de principios

Cada ficha responde, en este orden:
1. fundamento;
2. calidad de la evidencia y límites;
3. aplicación a finanzas personales;
4. qué hay hoy en CARTERA+;
5. oportunidades;
6. web;
7. móvil;
8. un ejemplo;
9. lo prohibido;
10. una hipótesis medible;
11. cómo se valida.

### 3.1 Fluidez cognitiva

| | |
|---|---|
| Fundamento | Lo que se procesa con facilidad se percibe como más claro, confiable y agradable. Esa sensación de facilidad se usa como pista para juzgar [R3, R4]. |
| Evidencia y límites | **B.** Efectos robustos en laboratorio y de tamaño variable. La fluidez también hace parecer cierto lo falso (efecto de verdad), así que sin exactitud es un riesgo. |
| En finanzas | La plata genera evitación (efecto avestruz [R34]). Si entender el estado cuesta poco, baja el costo de mirar. |
| Hoy en CARTERA+ | Cifra principal con veredicto («Libre para gastar»), números tabulares, `CifraGrandeV2`, voseo y términos de la casa. **Contra:** conviven 5 generaciones visuales, 149 tuteos y separadores «·» en cadena (doc 16, F-5). |
| Oportunidades | Unificar en v2 (etapas de coherencia y de paridad de edición). Un glosario único. Un veredicto en palabras junto a toda cifra principal. |
| Web | Columnas con la misma jerarquía que el teléfono, cifras alineadas a la derecha y tooltips accesibles para la fórmula. |
| Móvil | Una cifra por pantalla y el detalle en una hoja. La cifra se achica antes de cortarse. |
| Ejemplo | Abrir Hoy: «₡84.000 libres para gastar · vas ₡12.000 por debajo del ritmo». La persona responde «¿puedo cenar afuera?» sin hacer cuentas. |
| Prohibido | Usar la fluidez para que parezca cierto algo incierto (una proyección mostrada como hecho). Simplificar escondiendo un costo o un riesgo. |
| Hipótesis | Con veredicto en palabras, más personas responden bien «cuánto podés gastar hoy» en menos de 10 s que con la cifra sola. |
| Validación | Prueba moderada con 5 personas por ronda [R38]: tarea de comprensión, tiempo y respuesta correcta. Después, SEQ [R39]. |

### 3.2 Menos carga cognitiva

| | |
|---|---|
| Fundamento | La memoria de trabajo es limitada. Lo que no ayuda a la tarea (carga extrínseca) le quita capacidad a lo que sí ayuda [R1, R2]. |
| Evidencia y límites | **B.** Muy sólida en diseño instruccional. En interfaces se aplica por analogía, y la carga es difícil de medir directamente. |
| En finanzas | Las decisiones de plata ya traen carga intrínseca (riesgo, futuro, números). La interfaz no debería sumar más. |
| Hoy en CARTERA+ | `HojaV2` para el detalle, una pregunta por pantalla en v2 y tooltips «?» en vez de párrafos. **Contra:** la web anterior repite grillas de 4 KPI (por ejemplo, Patrimonio). |
| Oportunidades | Sacar las grillas repetidas al portar (etapa de coherencia). Contar campos y decisiones por flujo como línea base (esta etapa). |
| Web | Lo secundario se colapsa, y en las tablas se ven solo las columnas que deciden. |
| Móvil | Una acción principal, hasta 5 píldoras, y el resto en la hoja. |
| Ejemplo | Patrimonio móvil muestra el neto con su variación. Activos, pasivos y composición se abren con un toque. |
| Prohibido | Bajar la carga escondiendo información que la persona necesita para decidir (comisiones, intereses, vencimientos). |
| Hipótesis | En Patrimonio v2, la tarea «¿cuánto debés en total?» se resuelve en menos toques y con menos errores que en la versión anterior. |
| Validación | Prueba A/B moderada con el arnés y datos sintéticos: toques, tiempo, errores y SEQ. |

### 3.3 Reconocer antes que recordar

| | |
|---|---|
| Fundamento | Reconocer es más fácil que recordar sin pistas. Es una de las heurísticas de usabilidad [R5]. |
| Evidencia y límites | **A** para el fenómeno de memoria. **D** para el tamaño del beneficio en cada interfaz. Las sugerencias equivocadas cuestan corregirlas. |
| En finanzas | Los movimientos se repiten: mismos comercios, sobres y medios de pago. |
| Hoy en CARTERA+ | Sugerencias y recientes en registrar y en los formularios (unos 25 archivos), sobre sugerido por la cascada de categorización y plantillas. |
| Oportunidades | En Registrar v2: los 3 sobres más probables para ese comercio, destacados primero. Se eligen con un toque y **nada queda elegido sin que la persona lo elija**, decisión del 25-dic (`f37f9851`): el sobre anterior quedaba puesto y un gasto caía ahí sin querer. Recientes al primer toque en el buscador de sobres. |
| Web | Autocompletar con los recientes primero y atajos de teclado para elegir sugerencias. |
| Móvil | Píldoras con los 3 sobres más probables para ese comercio y hora. |
| Ejemplo | Al escribir «Auto Mercado», aparecen primero «Súper», «Hogar» y «Ocio», con «Súper» destacado como el más probable. Un toque lo elige. El medio «Tarjeta BAC» se sugiere de la misma forma. |
| Prohibido | Dejar elegido un valor que la persona no eligió (prevención de errores, 3.13). Precargar opciones que favorecen al negocio. Ocultar que un valor fue sugerido. |
| Hipótesis | Con sugerencias visibles, los toques por registro bajan de unos 5 a 3, sin más ediciones posteriores del sobre. |
| Validación | E2E con conteo de toques (determinista). En producción, un evento `registro_guardado` con `{con_sugerencia, editado_despues}` en el catálogo y sin montos. |

### 3.4 Ley de Hick

| | |
|---|---|
| Fundamento | El tiempo de decisión crece con el logaritmo del número de opciones igualmente probables [R6, R7]. |
| Evidencia y límites | **B.** Se cumple en tareas de reacción con opciones equiprobables. En menús con práctica o con búsqueda visual el ajuste es pobre [R8]. Guía para reducir opciones, no fórmula. |
| En finanzas | Demasiadas opciones frenan decisiones como en qué sobre poner algo o qué deuda pagar primero. |
| Hoy en CARTERA+ | Una sola recomendación principal en Hoy y 5 núcleos. **Contra:** Configurar presenta 4 asistentes a la vez, y Administrar duplica caminos (se retira en la etapa de paridad de edición). |
| Oportunidades | Ordenar las opciones por probabilidad y mostrar «siguiente paso» en Configurar. Retirar Administrar (etapa de paridad de edición). |
| Web | Menús con agrupación y búsqueda (⌘K) para lo infrecuente. |
| Móvil | El «+» abre 3 acciones frecuentes y «más». |
| Ejemplo | En Deudas, una sola recomendación («Pagá primero la tarjeta Promérica: es la de interés más alto»), con «ver otras estrategias» a mano. |
| Prohibido | Reducir opciones para empujar la que conviene al negocio. Esconder la opción de no hacer nada o de darse de baja. |
| Hipótesis | Con una recomendación principal en Deudas, más personas eligen una estrategia en su primera visita, y no hay más arrepentimientos (cambios dentro de 24 h). |
| Validación | Eventos de elección y de cambio con identificadores de catálogo, más una prueba moderada. |

### 3.5 Ley de Fitts

| | |
|---|---|
| Fundamento | El tiempo para alcanzar un objetivo depende de la distancia y del tamaño [R9, R10]. En pantallas táctiles hay que corregir por la imprecisión del dedo [R11]. |
| Evidencia y límites | **A.** Es de lo más robusto en HCI. En pantallas táctiles el modelo necesita ajustes, y la postura (una mano o dos) cambia qué está «cerca». |
| En finanzas | Las acciones frecuentes (registrar, aportar) tienen que ser las más fáciles de alcanzar. Las destructivas, no. |
| Hoy en CARTERA+ | «+» de 62 px abajo a la derecha, objetivos de 44 px o más [R42] y áreas de toque ampliadas (`.mk-pl::after`). **Contra:** el «+» tapa contenido en `/m/patrimonio` (F-12), y hay acciones en la esquina superior. |
| Oportunidades | Reservar el espacio inferior para el «+» y la barra, y alejar «Eliminar» de «Guardar». |
| Web | Objetivos grandes para lo frecuente, sin depender del hover, y foco visible. |
| Móvil | Acción principal en la zona del pulgar; confirmar o deshacer en lo destructivo. |
| Ejemplo | «Aportar» en la hoja de la meta queda abajo y a lo ancho; «Retirar» queda como secundaria. |
| Prohibido | Agrandar lo que conviene al negocio y achicar lo que conviene a la persona (cancelar, bajar de plan). |
| Hipótesis | Con «Aportar» en la zona del pulgar, baja el tiempo desde que se abre la hoja hasta que se aporta, sin más toques errados. |
| Validación | E2E con medición de tiempos y prueba moderada en teléfono real (iPhone y Android). |

### 3.6 Ley de Jakob

| | |
|---|---|
| Fundamento | La gente pasa la mayor parte del tiempo en otros productos, y espera que este funcione igual [R12]. Es consistente con lo que se sabe sobre transferencia de aprendizaje. |
| Evidencia y límites | **D.** Es una heurística de práctica. Lo «convencional» cambia con el tiempo y entre plataformas. |
| En finanzas | Las apps de bancos y de pago fijan expectativas (montos, confirmaciones, comprobantes). |
| Hoy en CARTERA+ | Hoja inferior, pestañas, deslizar para acciones, botón atrás de Android (`android-back-handler`) y teclado numérico para montos. |
| Oportunidades | Deslizar para editar o borrar en todas las listas de movimientos, con el mismo gesto en todas. |
| Web | Convenciones del escritorio: Enter envía, Escape cierra y el clic derecho no se usa. |
| Móvil | Convenciones de iOS y Android: atrás, deslizar y los tamaños del sistema. |
| Ejemplo | Deslizar un movimiento a la izquierda muestra «Editar» y «Eliminar», como en las apps de correo y banca. |
| Prohibido | Imitar la apariencia de un banco para generar una confianza que no corresponde. Convenciones que esconden costos. |
| Hipótesis | Con el mismo gesto en todas las listas, más personas encuentran «editar un movimiento» sin ayuda. |
| Validación | Prueba moderada de descubribilidad, con éxito de la tarea sin pistas. |

### 3.7 Principios de Gestalt

| | |
|---|---|
| Fundamento | Agrupamos lo cercano, lo parecido, lo que está encerrado y lo que se mueve junto [R13]. |
| Evidencia y límites | **A** para la percepción. **B** para su efecto en el rendimiento en una interfaz, que depende del contenido. |
| En finanzas | Agrupar bien evita mezclar categorías (real con proyectado, colones con dólares). |
| Hoy en CARTERA+ | Tokens semánticos (`--pos`, `--neg`), filas separadas por línea y una cifra con su etiqueta. **Contra:** 5 generaciones visuales y tarjetas dentro de tarjetas en lo heredado. |
| Oportunidades | Un color significa siempre lo mismo, y real y proyectado se separan también por el trazo, no solo por el color. |
| Web | Columnas alineadas y agrupación por espacio antes que por cajas. |
| Móvil | Secciones por proximidad, sin bordes de más. |
| Ejemplo | En Libertad, la línea real es continua y la proyección punteada, con la leyenda en palabras. |
| Prohibido | Agrupar una opción paga con las gratuitas para que pase por una de ellas. |
| Hipótesis | Con real y proyectado separados por el trazo, menos personas confunden la proyección con su saldo. |
| Validación | Prueba de comprensión con 5 personas: «¿cuánto tenés hoy?» y «¿cuánto tendrías en 2030?». |

### 3.8 Visualización del progreso hacia la meta

| | |
|---|---|
| Fundamento | El esfuerzo sube a medida que la meta se acerca (gradiente de meta [R14, R15]). Las metas específicas y con retroalimentación mejoran el desempeño [R16]. |
| Evidencia y límites | **B.** Hay evidencia de campo y de laboratorio. Una meta muy lejana o un progreso que no se mueve pueden desmotivar. El «progreso regalado» [R43] funciona, pero si es artificial es manipulación. |
| En finanzas | Ahorrar, pagar deudas y llegar a la libertad son procesos largos: el progreso visible sostiene el esfuerzo. |
| Hoy en CARTERA+ | Anillos de metas, «llegás en…», «libre de deudas en», ritmo del mes y los tres hitos. |
| Oportunidades | Sub-hitos reales (25, 50 y 75 %). Mostrar cuánto adelanta la fecha un aporte extra antes de confirmarlo. |
| Web | Gráfico con el hito siguiente marcado y su fecha estimada. |
| Móvil | El anillo se mueve con el aporte y la nueva fecha aparece al guardar. |
| Ejemplo | «Te faltan ₡120.000. Con ₡20.000 más este mes, llegás en abril y no en mayo.» |
| Prohibido | Empezar el progreso en un valor regalado que no es real. Barras que avanzan por abrir la app. Presión por «no perder» el avance. |
| Hipótesis | Con la fecha que adelanta un aporte visible antes de confirmar, sube la proporción de aportes por encima del sugerido, sin más retiros en 30 días. |
| Validación | Eventos `aporte_guardado` con `{sobre_sugerido: si/no}` y `retiro_guardado`, sin montos, por cohorte antes y después. |

### 3.9 Regla pico-final

| | |
|---|---|
| Fundamento | Al recordar una experiencia pesan más su momento más intenso y su final que la duración [R17, R18]. |
| Evidencia y límites | **B.** Es robusta para episodios aversivos y cortos. En HCI los resultados son mixtos y dependen de la tarea [R19]. No aplica a experiencias de semanas. |
| En finanzas | Registrar o revisar deudas puede ser desagradable: un buen final mejora el recuerdo de la tarea sin cambiar la verdad del dato. |
| Hoy en CARTERA+ | «Repartido. Cada colón tiene un destino.», avisos de éxito que nombran lo que pasó y el ritmo explorable. **Contra:** muchos flujos terminan en una lista sin cierre, y los errores terminan en un mensaje técnico. |
| Oportunidades | Cada flujo cierra con su resultado visible y la siguiente acción posible. Los errores terminan en un «qué hacer» claro. |
| Web | Confirmación en línea con el resultado y un enlace al siguiente paso. |
| Móvil | Aviso breve con el resultado, deshacer y vibración con el «ok». |
| Ejemplo | Al cerrar el mes: «Marzo cerrado. Ahorraste ₡85.000 y la tarjeta bajó a ₡310.000.» Después, «Planificar abril». |
| Prohibido | Inflar el final («¡Increíble!») cuando el resultado fue malo. Esconder un resultado negativo para que el recuerdo sea bueno. |
| Hipótesis | Con cierre de mes visible, más personas califican la tarea como fácil (SEQ de 6 o más) y vuelven al cierre del mes siguiente. |
| Validación | SEQ opcional después del cierre y retorno al cierre siguiente, por cohorte. |

### 3.10 Autoeficacia

| | |
|---|---|
| Fundamento | Las personas actúan cuando creen que pueden lograrlo. Las experiencias de dominio son la fuente más fuerte de esa creencia [R20]. |
| Evidencia y límites | **B.** La teoría es sólida. En finanzas, la autoeficacia financiera se correlaciona con la conducta [R21], pero casi toda la evidencia es correlacional. La educación financiera sola tiene efectos pequeños y que se desvanecen [R41]. |
| En finanzas | Quien se siente incapaz evita mirar. Los logros chicos y reales construyen capacidad. |
| Hoy en CARTERA+ | «Así quedan los dos sobres» antes de ajustar (`ajustar-sobre-v2`) y el Asesor con «Basado en». |
| Oportunidades | Vista previa del efecto en aportar, pagar y repartir. Pasos chicos con resultado visible en Configurar. |
| Web | Simulador al lado de la acción (pagar más, ¿cuándo termino?). |
| Móvil | Vista previa dentro de la hoja antes del botón. |
| Ejemplo | «Si pagás ₡30.000 extra, terminás la tarjeta en 8 meses y ahorrás ₡46.000 en intereses.» Después, «Pagar». |
| Prohibido | Prometer resultados («vas a salir de deudas») o generar falsa seguridad con proyecciones optimistas. |
| Hipótesis | Con la vista previa del efecto, sube la confianza financiera percibida (pregunta mensual opcional) en quienes la usan, y no suben las acciones deshechas. |
| Validación | Pregunta de autoeficacia breve, adaptada de [R21], antes y después del hito, más el evento de deshacer. |

### 3.11 Autonomía

| | |
|---|---|
| Fundamento | La autonomía, la competencia y la relación sostienen la motivación propia (teoría de la autodeterminación) [R22]. |
| Evidencia y límites | **B.** Hay una literatura amplia, sobre todo con autorreporte, y los diseños que controlan bajan la motivación propia. |
| En finanzas | Las decisiones de plata son personales. La persona tiene que sentir que decide ella. |
| Hoy en CARTERA+ | El Asesor propone y la persona decide; las acciones se pueden posponer o descartar; los avisos se apagan. |
| Oportunidades | Explicar los valores por defecto («elegimos esto porque…») y hacer reversible cualquier automatización. |
| Web | Preferencias explícitas, cada una con su efecto descrito. |
| Móvil | «Ahora no» y «No me lo vuelvas a sugerir», al mismo nivel que aceptar. |
| Ejemplo | «Te sugerimos mover ₡15.000 de Ocio a Súper. [Mover] [Ahora no] [No sugerir esto]». |
| Prohibido | Pedir confirmación con vergüenza («No, prefiero seguir endeudado»), acciones automáticas sin consentimiento o la baja escondida. |
| Hipótesis | Con «No sugerir esto», bajan las sugerencias descartadas repetidas y no baja la aceptación de las demás. |
| Validación | `aviso_respondido` con `{respuesta}` (el evento ya existe), por tipo de sugerencia. |

### 3.12 Respuesta inmediata

| | |
|---|---|
| Fundamento | Por debajo de 0,1 s se percibe como instantáneo, hasta 1 s se mantiene el hilo y pasados 10 s se pierde la atención [R23, R24, R25]. |
| Evidencia y límites | **A** para que la demora importa y **B** para los umbrales exactos, que son guías. Una respuesta falsa (decir «guardado» antes de tiempo) rompe la confianza. |
| En finanzas | Dudar si un pago o un registro quedó genera ansiedad y duplicados. |
| Hoy en CARTERA+ | Estados `pending` (más de 100 archivos), `aria-live` en avisos, cifra que rueda (`@number-flow`) y vibración con el «ok» (`vibrar()`, usada en 2 lugares). |
| Oportunidades | Vibración y aviso con resultado en todas las acciones que mueven dinero. Esqueletos con la forma final (CLS menor a 0,05). |
| Web | El botón cambia de estado en menos de 100 ms y el resultado se ve en línea. |
| Móvil | Vibración ligera con el «ok» del servidor, nunca antes. Movimiento reducido respetado. |
| Ejemplo | Tocar «Guardar»: el botón pasa a «Guardando…», llega el «ok», vibra, y el aviso dice «Gasto guardado en Súper · Deshacer». |
| Prohibido | Mostrar un éxito falso, celebraciones que demoran la tarea o vibrar ante un error. |
| Hipótesis | Con la respuesta inmediata en todos los guardados, bajan los duplicados detectados por cada 100 registros. |
| Validación | Duplicados detectados por la guarda (por evento) antes y después, y E2E que mide el tiempo hasta el cambio de estado. |

### 3.13 Prevención de errores

| | |
|---|---|
| Fundamento | Hay deslices (acciones no intencionadas) y equivocaciones (intenciones erradas) [R26, R27]. Prevenir cuesta menos que corregir [R5]. |
| Evidencia y límites | **B.** La teoría está consolidada y el consenso práctico es alto. Cada guarda agrega fricción: hay que dosificarlas. |
| En finanzas | Un monto mal leído, un duplicado o un borrado sin vuelta afectan la confianza en todo el producto. |
| Hoy en CARTERA+ | `MoneyField`, `parseMonto`, `inputMode="decimal"` (30 campos), guarda de duplicados, confirmación en lo destructivo y bloqueo del doble envío. **Contra:** `parseMonto("2 mil")` devuelve 2 (F-2), y deshacer existe en pocos lugares. |
| Oportunidades | Corregir F-2. Deshacer en todo lo que mueve dinero. Validación en línea que conserva lo escrito. |
| Web | Validación al salir del campo, con el mensaje unido al campo (`aria-describedby`). |
| Móvil | Teclado correcto, deshacer en el aviso y confirmación solo en lo irreversible. |
| Ejemplo | Escribir «2 mil»: el campo muestra «₡2.000». Si no se entiende, dice «Escribí el monto en números». Nunca guarda 2. |
| Prohibido | Usar la fricción de las guardas para frenar acciones que convienen a la persona (bajar de plan, borrar su cuenta). |
| Hipótesis | Con deshacer en todos los guardados, bajan las ediciones correctivas en los 5 minutos siguientes, y nadie pierde datos por un borrado accidental. |
| Validación | Eventos de deshacer y de edición posterior, y reportes de soporte. |

### 3.14 Divulgación progresiva

| | |
|---|---|
| Fundamento | Mostrar primero lo esencial y lo avanzado a pedido. Ayuda a quien empieza sin frenar a quien sabe [R28, R29]. |
| Evidencia y límites | **D/C.** Es una guía de práctica con apoyo indirecto en la carga cognitiva. Si lo importante queda escondido, falla. |
| En finanzas | La fórmula de «Libre para gastar» o el detalle de una proyección importan, pero no en el primer vistazo. |
| Hoy en CARTERA+ | Tooltips «?» (regla de la casa: nada de texto inline), hojas de detalle y «Ver los N». |
| Oportunidades | La fórmula de cada cifra principal a un toque. Configurar en pasos con «Saltar por ahora». |
| Web | Paneles colapsables y tooltips que se pueden cerrar y mantener (WCAG 1.4.13). |
| Móvil | Hoja inferior por niveles y «más detalle» al final. |
| Ejemplo | «Libre para gastar ₡84.000 (?)» abre: ingreso esperado − gastado a hoy − compromisos pendientes. |
| Prohibido | Esconder costos, condiciones, renovaciones o la baja dentro de lo «avanzado». |
| Hipótesis | Con la fórmula a un toque, menos personas preguntan al Asesor o a soporte «de dónde sale este número». |
| Validación | Preguntas del Asesor clasificadas por tema (identificador de catálogo, sin texto) y consultas a soporte. |

### 3.15 Modelos mentales consistentes

| | |
|---|---|
| Fundamento | Las personas actúan según un modelo propio de cómo funciona el sistema. Cuando el diseño lo respeta, hay menos errores [R30, R31]. La contabilidad mental ordena la plata en «cuentas» [R35]. |
| Evidencia y límites | **B/C.** La teoría tiene amplio consenso, pero se mide con métodos cualitativos. La contabilidad mental describe sesgos, no solo ayudas. |
| En finanzas | Los sobres calzan con la contabilidad mental: cada colón con un destino. |
| Hoy en CARTERA+ | 5 núcleos (Hoy, Flujo, Planes, Patrimonio y Asesor), la metáfora de los sobres y la distinción entre real, estimado y proyectado. **Contra:** hay caminos dobles con Administrar y términos que se mezclan (transacción y movimiento). |
| Oportunidades | Un glosario aplicado en todo, retirar Administrar (etapa de paridad de edición) y la misma acción en el mismo lugar en cada núcleo. |
| Web | La misma navegación y los mismos nombres que en el teléfono. |
| Móvil | Lo mismo: cada núcleo con la misma estructura de cabecera, pestañas y hoja. |
| Ejemplo | «Mover plata entre sobres» se llama igual y está en el mismo lugar en Flujo, en el cierre de mes y en el Asesor. |
| Prohibido | Usar la contabilidad mental para que un gasto parezca no contar («esto no sale de tu presupuesto»). |
| Hipótesis | Con términos unificados, más personas aciertan dónde encontrar una función en la prueba de árbol. |
| Validación | Prueba de árbol (*tree testing*) y de primer clic con 5 a 8 personas, antes y después de retirar Administrar. |

### 3.16 Asociaciones emocionales positivas

| | |
|---|---|
| Fundamento | Las emociones positivas amplían la atención y la disposición a explorar [R32]. Lo estético se percibe como más usable [R33]. |
| Evidencia y límites | **C.** La teoría de ampliar y construir tiene debates de réplica, y el efecto estética–usabilidad se reproduce solo en parte. La emoción positiva no reemplaza a la utilidad. |
| En finanzas | La plata genera ansiedad y vergüenza. Un tono sereno y sin culpa hace posible mirar (contra el efecto avestruz [R34]). |
| Hoy en CARTERA+ | Lujo silencioso, celebraciones sobrias de avances reales (sin confeti) y tono de criterio sin culpa. |
| Oportunidades | Revisar el tono de todos los estados negativos (pasado de presupuesto, atraso) para que digan qué hacer sin juzgar. |
| Web | Color semántico sobrio y estados negativos con la acción al lado. |
| Móvil | Lo mismo, con la vibración solo para el éxito confirmado. |
| Ejemplo | «Pasaste el sobre Ocio por ₡8.500. Podés moverlo desde Ahorro o ajustarlo para el mes que viene.» |
| Prohibido | Usar la emoción para vender (miedo, envidia, comparación social), celebrar actividad sin avance o vincular el ánimo a pagar un plan. |
| Hipótesis | Con estados negativos que dicen qué hacer, más personas actúan dentro de las 24 h siguientes a pasarse de presupuesto, y no bajan las aperturas de la app al otro día. |
| Validación | Eventos de ajuste después del aviso de sobre pasado y retorno a 24 h, más una pregunta opcional de tranquilidad. |

## 4. Barandas éticas

- **Prohibido siempre.** Se usa la taxonomía de patrones oscuros [R36, R37]:
  - insistencia (nagging);
  - obstrucción (baja escondida);
  - acción a escondidas (cargos o renovaciones sin aviso);
  - interferencia en la interfaz (botones engañosos, confirmación con vergüenza);
  - acción forzada;
  - urgencia y escasez falsas;
  - prueba social falsa.
- **Prohibido en CARTERA+:**
  - rachas que castigan;
  - recompensas variables;
  - insignias o puntos sin correlato financiero;
  - avisos para reenganchar sin un dato útil;
  - celebrar abrir la app;
  - comparar a la persona con otras;
  - mezclar proyección con hecho;
  - lenguaje de dopamina o de «adicción sana».
- **Métricas de baranda.** Toda hipótesis se mide junto con:
  - la tasa de avisos apagados;
  - las bajas del plan;
  - los deshacer y las quejas a soporte;
  - una pregunta opcional de tranquilidad o confianza.

  Si una métrica de interés sube y una de baranda empeora, el cambio no se da por bueno.
- **Privacidad.** Los eventos llevan solo identificadores del catálogo: ni montos, ni comercios, ni textos (doc 12).

## 5. Cómo se valida

| Método | Cuándo | Cómo |
|---|---|---|
| Revisión experta | Toda propuesta | Agente `revisor-neuroux` con esta ficha y la skill `cartera-neuroux` |
| Prueba moderada | Cambios de flujo o de comprensión | 5 personas por ronda encuentran la mayoría de los problemas grandes [R38]. Tareas, tiempo, éxito y SEQ [R39]; SUS [R40] por trimestre |
| Medición determinista | Toques, tiempos y estados | E2E y arnés con datos sintéticos (`cartera-visual-qa`) |
| Métricas de producto | Después del lanzamiento | `product_events`, antes y después, por cohorte, con métricas de baranda |
| Experimento A/B | Solo con tráfico suficiente | Hoy la base es chica: se prefieren antes y después con cohortes y pruebas moderadas. Ningún A/B sin cálculo del tamaño de muestra |

**Cómo se informa:** cada hipótesis se reporta como confirmada, no confirmada o sin datos suficientes. Nunca como «garantizada».

## 6. Oportunidades priorizadas para las etapas siguientes

Las etapas se nombran por su contenido, porque la numeración de M4 en adelante se ajusta con los próximos prompts (doc 07).

| # | Oportunidad | Principios | Etapa |
|---|---|---|---|
| N-1 | Corregir F-2 (`parseMonto("2 mil")`) y llevar deshacer a todo lo que mueve dinero | Prevención de errores, respuesta inmediata | Activación o entrada sin fricción (requiere aprobación: toca integridad financiera) |
| N-2 | Sugerencias destacadas en Registrar v2 (sobre y medio), que se eligen con un toque y sin preselección | Reconocer antes que recordar, Hick | Entrada sin fricción |
| N-3 | Vista previa del efecto en aportar, pagar y repartir | Autoeficacia, progreso hacia la meta | Activación y conversión |
| N-4 | Cierre visible en cada flujo; errores que dicen qué hacer | Pico-final, emociones positivas | Coherencia |
| N-5 | Glosario único, voseo y tono de los estados negativos | Modelos mentales, fluidez | Coherencia |
| N-6 | Zona del pulgar libre: el «+» no tapa contenido (F-12) | Fitts | Coherencia |
| N-7 | Real y proyectado separados por trazo en Libertad y en las metas | Gestalt, fluidez | Coherencia |
| N-8 | Configurar en pasos con «siguiente paso» y «Saltar por ahora» | Hick, divulgación progresiva, autonomía | Activación y conversión |
| N-9 | Eventos del catálogo para medir las hipótesis (`registro_guardado`, `aporte_guardado`, `deshacer`), sin datos sensibles | Medición | Red de seguridad y medición, con aprobación |

Ninguna se implementa sin aprobación. Todas pasan por las skills y los revisores de la tabla de gobernanza.

## 7. Referencias

- [R1] Sweller, J. (1988). Cognitive load during problem solving: Effects on learning. *Cognitive Science, 12*(2), 257–285.
- [R2] Sweller, J., van Merriënboer, J. J. G., & Paas, F. (2019). Cognitive architecture and instructional design: 20 years later. *Educational Psychology Review, 31*, 261–292.
- [R3] Alter, A. L., & Oppenheimer, D. M. (2009). Uniting the tribes of fluency to form a metacognitive nation. *Personality and Social Psychology Review, 13*(3), 219–235.
- [R4] Reber, R., Schwarz, N., & Winkielman, P. (2004). Processing fluency and aesthetic pleasure. *Personality and Social Psychology Review, 8*(4), 364–382.
- [R5] Nielsen, J. (1994). Enhancing the explanatory power of usability heuristics. *Proceedings of CHI '94*. Base de las 10 heurísticas de NN/g.
- [R6] Hick, W. E. (1952). On the rate of gain of information. *Quarterly Journal of Experimental Psychology, 4*(1), 11–26.
- [R7] Hyman, R. (1953). Stimulus information as a determinant of reaction time. *Journal of Experimental Psychology, 45*(3), 188–196.
- [R8] Seow, S. C. (2005). Information theoretic models of HCI: A comparison of the Hick–Hyman law and Fitts' law. *Human–Computer Interaction, 20*(3), 315–352.
- [R9] Fitts, P. M. (1954). The information capacity of the human motor system in controlling the amplitude of movement. *Journal of Experimental Psychology, 47*(6), 381–391.
- [R10] MacKenzie, I. S. (1992). Fitts' law as a research and design tool in human–computer interaction. *Human–Computer Interaction, 7*(1), 91–139.
- [R11] Bi, X., Li, Y., & Zhai, S. (2013). FFitts law: Modeling finger touch with Fitts' law. *Proceedings of CHI '13*.
- [R12] Nielsen, J. (2000). End of web design. Nielsen Norman Group. Origen de la «ley de Jakob».
- [R13] Wagemans, J., et al. (2012). A century of Gestalt psychology in visual perception: I. Perceptual grouping and figure–ground organization. *Psychological Bulletin, 138*(6), 1172–1217.
- [R14] Hull, C. L. (1932). The goal-gradient hypothesis and maze learning. *Psychological Review, 39*(1), 25–43.
- [R15] Kivetz, R., Urminsky, O., & Zheng, Y. (2006). The goal-gradient hypothesis resurrected. *Journal of Marketing Research, 43*(1), 39–58.
- [R16] Locke, E. A., & Latham, G. P. (2002). Building a practically useful theory of goal setting and task motivation. *American Psychologist, 57*(9), 705–717.
- [R17] Kahneman, D., Fredrickson, B. L., Schreiber, C. A., & Redelmeier, D. A. (1993). When more pain is preferred to less: Adding a better end. *Psychological Science, 4*(6), 401–405.
- [R18] Redelmeier, D. A., & Kahneman, D. (1996). Patients' memories of painful medical treatments. *Pain, 66*(1), 3–8.
- [R19] Cockburn, A., Quinn, P., & Gutwin, C. (2015). Examining the peak-end effects of subjective experience. *Proceedings of CHI '15*.
- [R20] Bandura, A. (1977). Self-efficacy: Toward a unifying theory of behavioral change. *Psychological Review, 84*(2), 191–215.
- [R21] Lown, J. M. (2011). Development and validation of a Financial Self-Efficacy Scale. *Journal of Financial Counseling and Planning, 22*(2), 54–63.
- [R22] Ryan, R. M., & Deci, E. L. (2000). Self-determination theory and the facilitation of intrinsic motivation, social development, and well-being. *American Psychologist, 55*(1), 68–78.
- [R23] Card, S. K., Moran, T. P., & Newell, A. (1983). *The Psychology of Human–Computer Interaction*. Erlbaum.
- [R24] Miller, R. B. (1968). Response time in man–computer conversational transactions. *AFIPS Fall Joint Computer Conference*.
- [R25] Nielsen, J. (1993). *Usability Engineering*. Academic Press. Límites de 0,1 s, 1 s y 10 s.
- [R26] Norman, D. A. (1983). Design rules based on analyses of human error. *Communications of the ACM, 26*(4), 254–258.
- [R27] Reason, J. (1990). *Human Error*. Cambridge University Press.
- [R28] Carroll, J. M., & Rosson, M. B. (1987). Paradox of the active user. En J. M. Carroll (Ed.), *Interfacing Thought*. MIT Press.
- [R29] Nielsen, J. (2006). Progressive disclosure. Nielsen Norman Group.
- [R30] Norman, D. A. (1983). Some observations on mental models. En D. Gentner & A. L. Stevens (Eds.), *Mental Models*. Erlbaum.
- [R31] Norman, D. A. (2013). *The Design of Everyday Things* (ed. revisada). Basic Books.
- [R32] Fredrickson, B. L. (2001). The role of positive emotions in positive psychology: The broaden-and-build theory of positive emotions. *American Psychologist, 56*(3), 218–226.
- [R33] Tractinsky, N., Katz, A. S., & Ikar, D. (2000). What is beautiful is usable. *Interacting with Computers, 13*(2), 127–145.
- [R34] Karlsson, N., Loewenstein, G., & Seppi, D. (2009). The ostrich effect: Selective attention to information. *Journal of Risk and Uncertainty, 38*(2), 95–115.
- [R35] Thaler, R. H. (1999). Mental accounting matters. *Journal of Behavioral Decision Making, 12*(3), 183–206.
- [R36] Gray, C. M., Kou, Y., Battles, B., Hoggatt, J., & Toombs, A. L. (2018). The dark (patterns) side of UX design. *Proceedings of CHI '18*.
- [R37] Mathur, A., et al. (2019). Dark patterns at scale: Findings from a crawl of 11K shopping websites. *Proceedings of the ACM on Human-Computer Interaction, 3*(CSCW).
- [R38] Nielsen, J., & Landauer, T. K. (1993). A mathematical model of the finding of usability problems. *Proceedings of INTERCHI '93*.
- [R39] Sauro, J., & Dumas, J. S. (2009). Comparison of three one-question, post-task usability questionnaires. *Proceedings of CHI '09*.
- [R40] Brooke, J. (1996). SUS: A «quick and dirty» usability scale. En *Usability Evaluation in Industry*. Taylor & Francis.
- [R41] Fernandes, D., Lynch, J. G., & Netemeyer, R. G. (2014). Financial literacy, financial education, and downstream financial behaviors. *Management Science, 60*(8), 1861–1883.
- [R42] Apple, Human Interface Guidelines (objetivos de 44 × 44 pt), y W3C, WCAG 2.2, criterio 2.5.8.
- [R43] Nunes, J. C., & Drèze, X. (2006). The endowed progress effect. *Journal of Consumer Research, 32*(4), 504–512.
- [R44] Schultz, W., Dayan, P., & Montague, P. R. (1997). A neural substrate of prediction and reward. *Science, 275*(5306), 1593–1599.
- [R45] Berridge, K. C., & Robinson, T. E. (1998). What is the role of dopamine in reward: Hedonic impact, reward learning, or incentive salience? *Brain Research Reviews, 28*(3), 309–369.
- [R46] Berridge, K. C., & Kringelbach, M. L. (2015). Pleasure systems in the brain. *Neuron, 86*(3), 646–664.
- [R47] Knutson, B., Adams, C. M., Fong, G. W., & Hommer, D. (2001). Anticipation of increasing monetary reward selectively recruits nucleus accumbens. *Journal of Neuroscience, 21*(16), RC159.
- [R48] Knutson, B., & Greer, S. M. (2008). Anticipatory affect: Neural correlates and consequences for choice. *Philosophical Transactions of the Royal Society B, 363*(1511), 3771–3786.
- [R49] Murayama, K., Matsumoto, M., Izuma, K., & Matsumoto, K. (2010). Neural basis of the undermining effect of monetary reward on intrinsic motivation. *PNAS, 107*(49), 20911–20916.
- [R50] Hamari, J., Koivisto, J., & Sarsa, H. (2014). Does gamification work? A literature review of empirical studies on gamification. *Proceedings of HICSS 2014*.
