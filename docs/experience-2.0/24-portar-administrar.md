# 24 · Portar «Administrar» y retirar el kit anterior (M6 · pasos siguientes)

> Estado: **aprobado por Memo el 30-dic**: el diagnóstico y las cinco olas, en ese orden; la ola 1 sale en un tren aparte, después del PR 5; para crear, un «Agregar» dentro de cada vista. Memo decidió el 27-dic que los pasos siguientes de M6 empiezan por portar «Administrar» (doc 22, decisión 4). Corte: `main` en `feb51b97` más el Tren 14 (#1249), 30-dic-2026.
> Diagnóstico y plan. No cambia código. Cada ola es su propio tren, con su aprobación y sus capturas.

## En una mirada

- **Qué es «Administrar».** En once pantallas de `/m`, crear, editar y borrar todavía viven en el kit anterior, detrás de `?administrar=1`. La v2 muestra, pero para cambiar algo hay que salir a otra pantalla, con otro aspecto y otro idioma visual. Es la mayor deuda de interfaz que queda (backlog B-16 a B-20).
- **La brecha es desigual.** En tres pantallas (Mi base financiera, Libertad e Indicadores) la v2 ya hace todo lo que se edita, pero la de siempre todavía muestra lecturas que la v2 no dibuja: el presupuesto contra lo real línea por línea, los tres hitos y la escalera, y todos los indicadores con su historia. Ahí falta portar la lectura, no la edición. En el otro extremo, Gastos (1.487 líneas, 24 acciones) y Transacciones (cuentas, reglas, plantillas y CSV) son el grueso del trabajo.
- **Se porta, no se reescribe.** Las acciones del servidor ya existen y están probadas: se llaman igual desde la v2. Cambia la piel (hojas `HojaV2`, filas `mk-row`, el mismo lenguaje de Registrar) y nada de la lógica.
- **Cinco olas**, de lo más barato a lo más caro. Al final de cada una, el núcleo pierde su «Administrar» y su ruta `?administrar=1` deja de alcanzarse desde la v2.
- **Criterio de salida (gate de M6, B-20):** ninguna ruta del kit anterior se alcanza desde la v2, y hay un E2E de crear y de ver por entidad.

## 1. Inventario: qué queda en el kit anterior

Por pantalla, lo que hace la de siempre (sus acciones del servidor) y lo que la v2 ya hace sin salir.

| Pantalla            | Kit anterior                                                                                                                                                                             | Ya en v2                                                                     | Falta en v2                                                                      |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Mi base financiera  | Saldo inicial y conciliar (`liquidity-manager`, 116 líneas); el presupuesto contra lo real línea por línea, la lectura de la base y la presión financiera                                | Saldo inicial y conciliar (`ajustar-liquidez-v2`)                            | Nada que editar; **la lectura**: presupuesto contra lo real y presión financiera |
| Libertad            | Definir el estilo de vida (`define-lifestyle-sheet`); los tres hitos, la escalera, de dónde sale el número de seguridad y los escenarios de retorno                                      | El estilo de vida (`estilo-de-vida-v2`)                                      | Nada que editar; **la lectura**: hitos, escalera y escenarios                    |
| Indicadores         | Solo lectura: todos los indicadores, con los de Estados Unidos y su historia                                                                                                             | Los principales                                                              | Nada que editar; **la lectura**: el resto de los indicadores y su historia       |
| Metas               | Crear, aportar, editar, ver el detalle, retirar, gastar desde la meta, revertir un movimiento y borrar (`goal-manager`, 820)                                                             | Aportar, editar y retirar (`meta-v2`); crear solo desde «Mis gastos del año» | Crear desde Metas, gastar desde la meta, revertir un movimiento, borrar          |
| Deudas              | Crear, editar, borrar, anotar un pago, corregir o borrar un pago (`debt-manager`, 727)                                                                                                   | Anotar un pago (`deuda-v2`)                                                  | Crear, editar, borrar, corregir o borrar un pago                                 |
| Ingresos            | Crear una fuente, editarla, borrarla, recibir una parte, asegurar el recurrente y quitar una línea fuera de fase (`income-manager`, 496)                                                 | Recibir una parte y editar (`fuente-v2`)                                     | Crear, borrar, recurrente y línea fuera de fase                                  |
| Gastos y sobres     | Presupuesto por sobre, categorías (crear, editar, separar, ocultar, mostrar, borrar, marcar esencial), copiar el mes anterior, reasignar y gastos (`gastos-manager`, 1.487, 24 acciones) | Ajustar el monto de un sobre (`ajustar-sobre-v2`)                            | Casi todo: categorías, copiar el mes, reasignar, esencial                        |
| Inversiones         | Dividendos, vender y quitar (`inversiones-manager`, 389)                                                                                                                                 | Aportar (`posicion-tocable-v2`)                                              | Dividendo, vender y quitar                                                       |
| Patrimonio          | Activos y pasivos: crear, editar y borrar (`patrimonio-manager`, 259)                                                                                                                    | Editar la clase de un activo (`clase-de-activos-v2`)                         | Crear y borrar activos; todo lo de pasivos                                       |
| Protección y fondos | Pólizas: crear, editar, borrar y pagar la prima; fondos de defensa (`proteccion-manager`, 378)                                                                                           | Pagar la prima (`ficha-con-polizas-v2`)                                      | Crear, editar y borrar pólizas; fondos                                           |
| Transacciones       | Cuentas, reglas, plantillas, importar CSV, la bandeja de revisión, enlazar, recibos (`accounts-`, `rules-`, `templates-manager`, `csv-import`)                                           | Editar, categorizar, duplicar, borrar y la hoja de pago (correo y Wallet)    | Cuentas, reglas, plantillas, CSV, enlazar y recibos                              |
| Cuenta              | Tras el PR 5, siete bloques con su aspecto de siempre dentro de las secciones (zona horaria, correos del banco, Apple Wallet, contraseña, hogar, legal y borrar)                         | Lo demás (PR 5)                                                              | La piel v2 de esos siete bloques (B-19)                                          |

## 2. Cómo se porta

- **La misma acción, otra piel.** Cada alta y cada edición es una `HojaV2` con los campos de Registrar (`registrar-v2`, el teclado de montos y las píldoras), y llama a la misma acción del servidor que hoy. Sin migraciones ni acciones nuevas, salvo que una ola muestre que falta algo, y entonces se propone aparte.
- **Dónde vive cada acción:** en la ficha de la entidad (tocar una meta, una deuda, una póliza) y, para crear, un «+» o «Agregar» en la vista del núcleo. Nada nuevo en la barra ni en la navegación.
- **Lo destructivo, con su confirmación de siempre.** Borrar o revertir pide confirmar en la misma hoja, en tono de peligro, y avisa qué se pierde. No se agrega ningún paso nuevo de seguridad ni se quita ninguno.
- **Las pantallas `?administrar=1` siguen funcionando** mientras dure la ola, para quien tenga un enlace guardado. Al cerrar un núcleo, su `?administrar=1` lleva a la vista v2 de ese núcleo.
- **El escritorio** usa las mismas hojas, como diálogos centrados (ya lo hacen `HojaV2` y la paleta).

## 3. Olas (cada una con su aprobación)

| Ola | Qué                                                                                                                                                                                                                                   | Por qué en este orden                                              | Esfuerzo | Riesgo     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | -------- | ---------- |
| 1   | **Cuenta en v2** (B-19): los siete bloques del PR 5 con piel v2. Y, primero en el lienzo y con tu aprobación, **la lectura** que falta en Mi base financiera, Libertad e Indicadores; al portarla, esas tres pierden su «Administrar» | Nada nuevo que editar; cierra lo que el PR 5 dejó a medias         | M        | Bajo       |
| 2   | **Altas en hoja** (B-16): metas, deudas y fuentes de ingreso, con editar y borrar                                                                                                                                                     | Lo más usado después de Registrar; las acciones son pocas y claras | M        | Medio      |
| 3   | **Patrimonio y protección** (B-17): inversiones (dividendo, vender, quitar), activos y pasivos, pólizas y fondos                                                                                                                      | Menos frecuente, más campos                                        | M–A      | Medio      |
| 4   | **Gastos y sobres**: categorías, copiar el mes, reasignar, esencial                                                                                                                                                                   | El gestor más grande; toca el presupuesto vivo                     | A        | Medio–alto |
| 5   | **Transacciones** (B-18): cuentas, reglas, plantillas, CSV, enlazar y recibos. Luego **B-20**: borrar los gestores del kit anterior que ya no use nadie                                                                               | Lo más técnico; se cierra M6                                       | A        | Medio      |

Cada ola sale en un tren propio: en borrador, con las pruebas rápidas, y a mezcla con las 7 y las capturas aprobadas por Memo.

## 4. Cómo se valida

- **Por entidad:** un E2E que crea, ve, edita y borra desde la v2, sin pasar por `?administrar=1` (B-16 a B-18).
- **Por núcleo cerrado:** una prueba que recorre la v2 y comprueba que ningún enlace lleva al kit anterior (B-20).
- **axe WCAG 2.2 AA** con cada hoja abierta, en claro y oscuro.
- **Capturas** nuevas de cada hoja, con la aprobación escrita de Memo.
- **Peso:** sin subir topes. Las hojas se cargan al abrirse, como la de atajos y la paleta.
- **Paridad:** la matriz del doc 04 se actualiza por núcleo al cerrar su ola.

## 5. Lo que no se hace

- Cambiar qué hace una acción, sus validaciones o sus reglas de negocio.
- Agregar entidades o campos nuevos.
- Tocar `src/lib/ai/**` o el cobro (eso es el PR 6 del paso 16).
- Rediseñar las vistas v2 que ya están aprobadas: solo se les suma dónde crear y editar.

## 6. Riesgos

- **Gastos y sobres** tiene la lógica más fina (separar y unir categorías, copiar el mes). Se porta pantalla por pantalla y con la misma prueba de presupuesto que hoy.
- **Borrar y revertir** cambian datos de verdad: van siempre con confirmación y con su E2E.
- **Enlaces guardados** a `?administrar=1`: nunca dan error; caen en la vista v2.
- **Tiempo:** las olas 4 y 5 son las largas. Si hace falta, se parten en dos trenes cada una.

## 7. Decisiones (30-dic)

1. Diagnóstico y cinco olas, en ese orden: **sí**.
2. La ola 1: **en un tren aparte**, después del PR 5 (Tren 14).
3. Para crear: **un «Agregar» dentro de cada vista**.
