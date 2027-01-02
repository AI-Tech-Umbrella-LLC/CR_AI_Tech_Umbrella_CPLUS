# Estado de CARTERA+ Experience 2.0

Documento vivo. Lo actualiza quien cierra una sesión de trabajo del programa. Es lo primero que lee una sesión nueva (skill `exp2-recuperar-contexto`).

**Última actualización:** 1-ene-2027 · Elsa (Claude) con Memo.

## Dónde estamos

| | |
|---|---|
| Etapa | **M6 · paso 16 · Arquitectura de información y navegación** (doc 22). PR 1 a 5 en main: paleta, insignias, volver con contexto, atajos y tableta, y Cuenta por secciones (#1249). **PR 6** (derechos de plan, con aviso y 30 días) en borrador (#1255): espera el visto bueno de David porque toca `src/lib/ai` y el cobro. **Portar «Administrar» (doc 24, aprobado el 30-dic):** la ola 1 está en main (Tren 17, #1257: Cuenta con la piel v2, la escalera de Libertad, todos los indicadores y el desvío del plan). Las dos piezas que faltaban de esa ola van en el Tren 19: la presión financiera y la lectura de la base en Flujo (solo lectura), y la contraseña en el mismo lugar. Sigue la ola 2: altas en hoja (metas, deudas y fuentes de ingreso). **M5** cerrado, también en teléfonos (doc 21 §5.2). M4, M3, M2, M1 y M0 cerrados |
| Mezclas | Un tren a la vez, con el turno en el tablero de David (`pasos/mez-00`). Hoy lo tiene el Tren 18 de David (#1265: el CI de enero y las compras vencidas) |
| Prueba local | Stack de Supabase en Docker en el Mac, servidor congelado (`npm run qa:start`) y capturas con Playwright. Sirve para ver y probar la v2, que la vía de capturas de CI no cubre (se compila sin `NEXT_PUBLIC_M_SHELL_V2`) |
| Respaldo | `~/ca-respaldos/2026-12-25-pre-experience-2.0/` (bundles verificados, `LEEME.txt`) |

## Esperando

1. **David:** visto bueno al alcance y a la fecha del PR 6 (#1255), y la regla de `project.pbxproj` para la capa nativa (doc 23).
2. **Memo:** pegar en Supabase la plantilla nueva del correo de confirmación (fila `mez-alta-correo` del tablero).
3. **Memo:** subir los 3 parches pendientes (moneda de visualización, adelantar cuotas, monitor de fondos) por su propio PR, y verificar en el panel de Supabase que los respaldos de la base estén activos.

## Bloqueos y riesgos vivos

- `/m` de producción es lo que ven las apps de las tiendas. Todo cambio llega a iOS y Android al instante.
- CI no captura la interfaz v2 (brecha E-01). Hasta cerrarla, la revisión visual es con la prueba local y capturas para Memo.
- E2E nav-v2 tiene fallas intermitentes conocidas (se repite el job hasta 3 veces; #1254 en observación).
- Las vistas previas de Vercel usan la base de producción.
- Al Mac le quedan unos 28 GB libres.
- **Conectores de Claude Code en el Mac (decisión de Memo del 25-dic: quedan activos).** El Supabase de claude.ai está conectado con acceso a producción, y la sesión corre en «auto mode». Ninguna sesión de Experience 2.0 usa Supabase para escribir: las migraciones y los cambios de datos los hace Elsa, con el «adelante» explícito de Memo.

## Gate M0 · Fundación del proyecto (cerrado 8/8)

| # | Punto | Estado |
|---|---|---|
| 1 | Historia del proyecto recuperada | ✅ `00-contexto-producto.md` |
| 2 | Rediseños anteriores identificados | ✅ `00`, sección «Historia del diseño» |
| 3 | Código original protegido | ✅ Respaldo verificado y el árbol de Memo intacto |
| 4 | Entorno Experience 2.0 independiente | ✅ Worktree y rama aislados |
| 5 | Pruebas de referencia ejecutadas | ✅ Formato, lint, tipos, 7.985 pruebas, build y peso en verde |
| 6 | Inventario funcional documentado | ✅ `02`, `03` y `04` |
| 7 | Matriz PRESERVE / REFINE / ELEVATE / REBUILD / EXTEND | ✅ `05` (20 brechas, ningún REBUILD) |
| 8 | Oportunidades priorizadas | ✅ `06` |

## Gate M1 · Gobernanza de IA

| # | Punto | Estado |
|---|---|---|
| 1 | `CLAUDE.md` actualizado | ✅ Sección «Experience 2.0» (5 pasos) y correcciones de hechos (Next 16, ESLint CLI, ~150 migraciones). Commit `0cbb0343` más ajustes |
| 2 | Reglas anteriores válidas preservadas | ✅ Solo se quitaron 4 líneas de hechos desactualizados. Todas las secciones previas (marca, CSS de marketing, voseo, seguridad, IA, hogar, adquisición) siguen. `10-decisions.md` sin filas tocadas |
| 3 | Directiva maestra incorporada | ✅ El texto original y el mapa sección por sección están en `13-directiva-maestra.md` |
| 4 | Documentación persistente creada | ✅ `docs/experience-2.0/` del `00` al `15`, `ESTADO.md` y `CHANGELOG.md`; 7 reglas, 15 skills (12 `cartera-*` y 3 de proceso) y 7 agentes revisores |
| 5 | Prueba de memoria exitosa desde una sesión nueva | ✅ Sesión nueva de Claude Code 2.1.174 en el worktree del Mac, en modo plan y sin herramientas (25-dic, 19:12 UTC). Citó el título de la sección de `CLAUDE.md` y los encabezados de las 4 reglas globales, cargados solos; las 3 reglas por ruta no se cargan hasta tocar interfaz, como está diseñado. Explicó la filosofía, las 5 clases, integridad, paridad, privacidad, gates y aprobaciones. Mejoras aplicadas a partir de la prueba: un resumen del estándar de diseño en la regla siempre cargada y `ESTADO.md` importado desde `CLAUDE.md` |

## Gate M2 · Skills & Tooling (cerrado 7/7 el 26-dic)

| # | Punto | Estado |
|---|---|---|
| 1 | Herramientas existentes auditadas | ✅ Doc 14 |
| 2 | Frontend Design verificado | ✅ Instalado y apagado en el repo (H-01); lo reemplaza `cartera-design` |
| 3 | Dependencias compatibles aprobadas | ✅ Sale Tabler, entra Lighthouse CI; las opcionales tienen sus disparadores |
| 4 | Skills personalizados creados o reutilizados | ✅ 12 `cartera-*` y 3 `exp2-*` (doc 15) |
| 5 | Subagentes configurados | ✅ 7 revisores |
| 6 | Invocación de skills probada | ✅ En una sesión nueva: descubrimiento, invocación explícita, selección automática y revisor |
| 7 | Controles automáticos funcionando | ✅ Hooks, `npm run calidad` y CI; PR #1155 mergeado con los 7 checks requeridos en verde (doc 16) |

## Gate M3 · NeuroUX

| # | Punto | Estado |
|---|---|---|
| 1 | Marco fundamentado en evidencia | ✅ Doc 08 v2: escala A–D, la neurociencia de la satisfacción (1.1) y 50 referencias (PR #1156, mergeado) |
| 2 | Principios traducidos en decisiones concretas | ✅ 16 fichas con web, móvil y ejemplo; «En una mirada»; las mejoras mínimas de cada mapa |
| 3 | Recorrido emocional documentado | ✅ Doc 17: 12 flujos en 16 dimensiones |
| 4 | Oportunidades priorizadas | ✅ N-1 a N-9 y el grupo F del backlog (B-27 a B-44), con orden sugerido |
| 5 | Hipótesis medibles definidas | ✅ Una por ficha y una validación por mapa, cada una con su baranda. La línea base se mide con B-43 y B-44 |
| 6 | Diseño ético y no manipulativo | ✅ Barandas (sección 4), lista cerrada de momentos distintivos y revisor que bloquea los patrones oscuros. Parte se controla sola: el chequeo de texto bloquea festejos y emojis |

## Decisiones del 25-dic

- `E2-01`: gobernanza aprobada.
- `E2-02`: refinar los mockups. Primero en el lienzo, después se portan (ítem B-26, etapa M4).
- `E2-03`: metodología M0–M9, con M1 como gobernanza de IA.

## Antes de M2 (25-dic)

- **Cadena mínima:** se quitó Tabler y se instaló Lighthouse CI. Hay línea base de rendimiento (doc `14`, sección 8).
- **Ecosistema de skills:** 12 skills `cartera-*` y 7 revisores, obligatorios por tipo de tarea según la regla de gobernanza (doc `15`).
  - Descubrimiento, invocación explícita, selección automática y revisor independiente probados en una sesión nueva.
- **Control de calidad automatizado:** hooks de Claude Code, `npm run calidad` y controles en CI (doc `16`).
  - Probados con casos que pasan y que fallan: 230 pruebas nuevas, sesiones reales de Claude Code y Playwright local en las rutas públicas.
  - En local, `wcag22aa` no suma violaciones en las rutas públicas.
  - Las rutas con sesión, `/m` v2 y el simulador se verifican en el CI del PR.
- Todo está en el PR #1155 (borrador, rama `chore/experience-2.0-gobernanza`, rebasada sobre `main`).
  - El CI verificó los controles nuevos.
  - Registró como defectos conocidos F-9, F-10 y F-11 (texto o scroll a 320 px) y anotó F-12, todos para M4 u M8.
  - Memo aprobó por escrito 1 diff visual de 1 píxel.
- Falta la aprobación final de Memo para el merge, que es por rebase.

## M4 · paso 13 · Evolución visual (25-dic)

- Tres propuestas sobre el mockup aprobado: A conservadora, B equilibrada y C ambiciosa. Se compararon en 24 marcos (Hoy y Patrimonio en el teléfono, Hoy en escritorio; claro y oscuro), con datos sintéticos.
- Decisión de Memo: **C sin Newsreader** (títulos en Sora 400; cero fuentes nuevas), sin degradar el rendimiento actual, y **vidrio líquido** de 1 px y 15 % en gráficos y libro mayor (E2-04).
- Correcciones comunes ya incluidas: E2-02 (sin cejas en mayúsculas ni cadenas con «·»), F-12 (el contenido termina antes de la barra) y pestañas «prioridad+» sin texto cortado.
- Salvaguarda: Lighthouse CI antes y después en `/m` y escritorio; si empeora, la cifra principal y la acción pasan a superficie opaca.
- 26-dic: lienzo portado por tandas (4, 13, 13 y 3 pantallas) en una página aparte, con los originales intactos. Memo lo aprobó sin ajustes (E2-05). Los `C-*`, `direccion-c.css` y el lienzo entran al repo en `docs/cartera-plus-redesign/mockups/`.

## Fuera de etapa

- **Textos de privacidad juntos (27-dic, aprobados por David).** En el Tren 5 (#1229). El día de la mezcla se pone la fecha en `src/lib/legal/version.ts`. Tiene que estar publicado antes de encender `NEXT_PUBLIC_PUSH` o el atajo de iOS 27, y antes de mandar a Play el binario de Android que lee notificaciones.
- **Salir de un hogar (27-dic, pedido por David).** En el Tren 5 (#1229). Migraciones `20261227000030` y `20261227000031` aplicadas en producción. Falta el arreglo de las líneas de presupuesto derivadas con nombre repetido.
- **Google Wallet con monto y tarjeta en un renglón (27-dic, pedido por David).** En el Tren 5 (#1229). Falta ver un aviso real en un teléfono.
- **W-10 · Cierre de mes con el estado de cuenta (27-dic, pedido por David).** Rama `feat/cierre-con-estado-de-cuenta`, PR #1208, publicación aprobada por David. Sin migración. Falta probarlo con archivos de cada banco en un teléfono real.
- **H-04 · Constancia en Hoy (27-dic, pedido por David).** En el paquete #1230. Apagada con `NEXT_PUBLIC_CONSTANCIA`. Sin migración. Falta decidir si la cuenta es diaria (como está) o semanal, y verla en un teléfono.
- **H-06 · «Tu semana» en Flujo · Resumen (27-dic, pedido por David).** En el paquete #1230. Apagada con `NEXT_PUBLIC_TU_SEMANA`. Sin migración. Falta decidir si lleva trivias, la revisión de diseño de la hoja y verla en un teléfono.
- **H-07 · Ritual de cierre de mes (27-dic, pedido por David).** En el paquete #1230. Va apagado detrás de `NEXT_PUBLIC_RITUAL_CIERRE`. Falta probarlo en un teléfono y con una cuenta real.
- **H-08 · Día de pago (27-dic, pedido por David).** En el paquete #1230. Apagado con `NEXT_PUBLIC_DIA_DE_PAGO`. Sin migración. Falta probarlo en un teléfono.
- **El precio de `/suscripcion` es el que se cobra (27-dic, pedido por David).** En el paquete #1230. Falta probarlo con una suscripción anual en Stripe de prueba.
- **R-3 · Sin sesión no se carga nada (27-dic, pedido por David).** En el paquete #1230. Cubre `loadBaseView`, las 7 páginas de `/m` que salían a proveedores sin sesión y «Administrar movimientos», que consultaba la base.
- **Precios al día (R-1, R-4 y R-5, 27-dic, pedido por David).** En el paquete #1230. Refresco por minuto y vigilancia, con dos crons nuevos. Falta cargar `OPS_ALERT_EMAIL` en Vercel y mirar los registros después de mezclar.
- **IA-1 · Permiso antes de usar la IA (27-dic, pedido por David; requisito de Apple 5.1.2(i)).** En el Tren 3 (#1209). La migración `20261227000003_permiso_ia.sql` ya está aplicada en producción; se registra al mezclar. El permiso es de cada persona y el Asesor usa las finanzas completas del hogar (decisión de David). Falta actualizar el texto de `/privacidad` y probarlo en un iPhone y un Android, con VoiceOver y TalkBack.
- **R-2 · El precio dice su hora (27-dic, pedido por David).** En el Tren 3 (#1209). Sin migración. No cubre el selector de moneda con un bitcoin viejo ni los formularios de alta.
- **Alertas de precio y renovación del canal que cobra (27-dic, pedido por David).** En el Tren 3 (#1209). Sin migración. Falta probar la renovación con una cuenta que tenga la tienda y Stripe a la vez.
- **Esqueleto sin campana e ingresos claros (27-dic, pedido por David).** En el Tren 6. Sin bandera propia y sin migración: se ven con la interfaz nueva al mezclar. Falta verlos en un teléfono.
- **H-09 · Cápsulas «¿Por qué…?» (27-dic, pedido por David).** En el Tren 6. Apagadas con `NEXT_PUBLIC_CAPSULAS`. Sin migración. Falta verlas en un teléfono y con una cuenta real.
- **H-11 · «Tu ruta» en Hoy · Progreso (27-dic, pedido por David).** En el Tren 6. Apagada con `NEXT_PUBLIC_RUTA`. Sin migración. Falta probarla con una cuenta real y en un teléfono, y que David decida qué ofrecen las etapas 4 y 5 a quien no tiene inversiones en su plan. Antes de prenderla: las lecturas de deudas y posiciones devuelven una lista vacía si la base falla, y la etapa podría salir mal.
- **Hoy v2 sin cargas de más y avisos con freno (27-dic, pedido por David).** En el Tren 7 (#1234). Sin bandera propia y sin migración. Falta medir el tiempo de carga en producción y verlo en un teléfono.
- **Montos con dos monedas en fondos, Acciones y Planes · Metas (27-dic, pedido por David).** En el Tren 7 (#1234). Sin migración. Falta probarlo con una cuenta de dos monedas. Las acciones que ya se marcaron como hechas conservan el rótulo que tenían ese día.
- **Configurar: el objetivo en la moneda del fondo y guardar un aporte sin borrar datos (27-dic, pedido por David).** En el Tren 7 (#1234). Sin migración. **No se corrige solo:** los datos que «Guardar aporte» ya borró no se recuperan desde la meta, y un monto del período achicado se arregla editándola. Pendiente: pasar a un «?» la explicación que quedó como texto bajo el campo del aporte («Este fondo está en USD…»).
- **La hoja de una inversión (28-dic, pedido por David).** En el Tren 9 (#1236), ya en `main`. Sin bandera y sin migración. Falta probar la X en un iPhone y un Android. El gráfico de la web clásica, que usaba la misma serie, se corrige en el Tren 15.
- **Números de cada inversión (28-dic, pedido por David).** En el Tren 10. Sin bandera y sin migración. Cambia «Invertido», ganancia y rendimiento de las posiciones cuyo promedio se guardó redondeado. Falta verlo con una cuenta real. Quedan para otro cambio:
  - los dividendos por porcentaje usan el promedio redondeado (`derived-budget-service.ts` y `dividend-service.ts`);
  - con costo cero, el rendimiento se lee 0,0 % aunque haya ganancia;
  - ampliar los decimales de `average_cost` necesita una migración: está propuesta, sin correr, para cuando esto esté en producción.
- **Campo de monto con tres decimales (28-dic, pedido por David).** En el Tren 10. Sin bandera y sin migración. En un precio por unidad, «36.125» con punto se sigue leyendo como 36125, porque el punto es de miles. Falta verlo en un teléfono.
- **Insignias, ritmo y widget sin frenar la navegación (28-dic, pedido por David).** En el Tren 10. Sin bandera y sin migración. Falta probarlo en un teléfono, también el widget.
- **Flujo · Resumen y Recurrentes sin lecturas de más (27-dic, pedido por David).** En el Tren 11. Sin bandera y sin migración. Falta medir el tiempo de carga en producción y verlo en un teléfono.
- **La foto del mes no se pisa con ceros (28-dic, pedido por David).** En el Tren 11. Sin bandera y sin migración. **No se corrige solo:** falta buscar en producción, en solo lectura, las fotos que ya quedaron mal. Pendiente: la foto se guarda en la moneda del selector rápido y la fila no dice cuál es.
- **Vender, retirar y dar de alta inversiones (28-dic, pedido por David).** En el Tren 13, junto con los cupones de una nota en su hoja y los decimales de las alertas de precio (web, aviso y Asesor). Sin bandera y sin migración. Falta verlo con una cuenta real y en un teléfono.
  - **No se corrige solo:** las cotizadas que ya se guardaron sin símbolo o como 1 unidad quedan igual. Se arreglan editándolas.
  - Quedan para otro cambio: la pantalla nueva sugiere el promedio al aportar; el asistente de Crecimiento no pide la fecha de compra; y el aporte mensual automático de una posición vendida entera sigue activo y la vuelve a abrir.
  - **Decide David:** cómo se trata el retiro de una cuenta (hoy: pérdida e ingreso); que eliminar borre ventas y dividendos aunque el aviso diga que se conservan; el interés que no sigue al saldo; «Dividendos/mes»; la palabra «renta» en cuentas y préstamos; el «pago neto» de una propiedad; y el dividendo calculado sobre el costo.
- **La web de patrimonio con los números del teléfono y los pendientes de la auditoría (30-dic, pedido por David).** En el Tren 15. Sin bandera y sin migración. Falta verlo con una cuenta real y en un teléfono, y probar el corte del correo contra el servidor real.
  - Quedan para otro cambio: la ventana «Valoración» de la web rechaza el 0; el detalle web de un plan a plazo no muestra sus pagos; y al comprar desde la web una posición manual que vale 0, el formulario abre con ese 0 y lo guarda en la posición nueva.
  - **Decide David:** los períodos 1M y 3M, la moneda del objetivo de las alertas y la de los totales.
  - Afuera a propósito: que irse a mitad de una carga no corte lo que se estaba guardando. Toca `src/lib/supabase/server.ts`, zona protegida, y espera el sí de David o de Memo.
- **Compras vencidas y el CI tras el cambio de mes (1-ene, pedido por David).** En el Tren 18 (#1265, con el #1263). Sin bandera y sin migración. Falta probar en un iPhone y un Android la restauración y la recompra con una suscripción vencida.
  - Quedan para otro cambio: en `/transacciones` web, a 390 px, el nombre del comercio casi no se ve; y el job de a11y siembra con la fecha real, así que sus datos cambian cada mes.
- **Apariencia en `/m` (27-dic, pedido por David).** Rama `fix/apariencia-en-perfil`, PR en borrador, sin mezclar. Falta probar en un iPhone el paso por el selector de apps.
- **W-6 · Aviso en el teléfono de los gastos del correo del banco (27-dic, pedido por David).** Rama `feat/push-gasto-detectado`, PR en borrador, sin mezclar. Sin migración. Detrás de `NEXT_PUBLIC_PUSH`, apagada. Los avisos no llevan monto, comercio ni sobre. Antes de prenderla: probar en un iPhone y un Android.
- **W-1 · Pagos de Apple Wallet sin monto (26-dic, aprobado por David).** Rama `feat/wallet-monto-pendiente`, sin mezclar. David aplica la migración `20261226000001_wallet_sin_monto.sql` **antes** de mezclar (sin ella, el pago sin monto no se guarda y la persona recibe el pedido de registrarlo a mano).
- **W-2 · Cómo llegó cada gasto y preguntar solo cuando hay duda (26-dic, aprobado por David).** Rama `feat/gastos-origen-y-dudas`, encima de W-1: se mezcla después. Sin migración propia.
- **W-3 · Los avisos del banco entran solos si ya conocés el comercio (26-dic, aprobado por David).** Rama `feat/correo-registra-solo`, PR #1184 en borrador, encima de W-2: se mezcla después. David aplica la migración `20261226000002_correo_registra_solo.sql` **antes** de mezclar. La sección 6 de la política de privacidad ya lo dice (texto aprobado por David); la versión legal sube al 2026-12-26, así que al desplegar vuelve a salir la barra de aceptación a todas las personas.
- **W-4 · Recordar «No, son dos» y avisar si el correo del banco se queda callado (26-dic, pedido por David).** Rama `feat/correo-vigilancia`, en borrador, encima de W-3: se mezcla después. David aplica la migración `20261226000003_correo_vigilancia.sql` **antes** de mezclar.
- **W-9 · Los pagos que esperan, a la vista en Hoy y en Transacciones (27-dic, aprobado por David).** Rama `feat/pagos-a-la-vista-sobre-main`, PR en borrador; W-2, W-3 y W-4 ya están en `main` (#1193). Sin migración propia. Falta probarlo en un iPhone real (fechas «Del» y «Al» incluidas) y aprobar las capturas si el diff visual marca alguna.
- **W-8 · Pagos desde una notificación del teléfono (27-dic, pedido por David).** Rama `feat/pagos-por-notificacion` (#1206). La migración `20261227000001_pagos_por_notificacion.sql` ya está aplicada en producción. Falta poner `NEXT_PUBLIC_WALLET_SHORTCUT_27_URL`, recién después de probar el atajo en un iPhone con iOS 27. El texto de privacidad va en el Tren 5 (#1229).

## Gate M5 · Design System (revisión del 27-dic)

| Punto | Estado | Evidencia |
| --- | --- | --- |
| Design System existente evolucionado | Cumplido | Doc 19: evoluciona el sistema actual con la dirección C, sin uno paralelo |
| Tokens centralizados | Cumplido | `tokens-semanticos.css` → `tokens-semanticos-v2.css`, con estados y `--mov-*` (#1163, #1166, #1188) |
| Componentes reutilizables | Cumplido | 10 componentes con pruebas y referencia en el doc 20 (#1168); se adoptan al portar (M6) |
| Materiales translúcidos aprobados | Cumplido | Doc 19 §3 y los 33 artboards C; «Reducir transparencia» con puente iOS (#1182). Falta probarlo en el iPhone |
| Motion System aprobado | Cumplido | Doc 21; PR 1 a 4 (#1188, #1189, #1192, #1196) |
| Estados interactivos completos | Cumplido (#1211) | Estados (#1166, #1189), vibración de píldoras y vistas (PR de cierre). La hoja arrastrable pasa a M6 (aprobado por Memo) |
| Accesibilidad y rendimiento verificados | Cumplido (#1211), salvo teléfonos reales | axe WCAG 2.2 AA en las dos vitrinas; `<main>`; 60 cuadros por segundo con y sin C en escritorio, CPU ×4 y WebKit; Lighthouse 92 con y sin C (doc 21 §5.1). Falta la lista del doc 21 §5.2 en iPhone y Android |
| Catálogo visual de componentes disponible | Cumplido | `/m/dev/sistema` (#1180, #1181) y `/m/dev/movimiento` (#1196), en el diff visual |

