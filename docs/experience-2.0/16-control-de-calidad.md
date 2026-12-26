# 16 · Control de calidad automatizado

Memo aprobó estos controles el 25-dic-2026. Se apoyan en la infraestructura existente y no suman dependencias.

El documento dice, control por control:
- qué hace cumplir;
- dónde corre;
- cuánto cuesta;
- cómo se probó;
- **qué no puede garantizar**.

## 1. Las tres capas

| Capa | Cubre a | Dónde vive |
|---|---|---|
| Hooks de Claude Code | Las sesiones de Claude Code abiertas en este repo | `.claude/settings.json` y `.claude/hooks/` |
| Scripts del repo | A cualquiera que los corra, persona o agente | `scripts/calidad/`, `npm run calidad` |
| CI, más el ruleset de `main` | Todo lo que quiere entrar a `main`, sin excepción | `.github/workflows/ci.yml` y el ruleset «main protegida» |

**Los hooks son la primera barrera, no la última.** Una persona en su terminal, otro agente u otra herramienta (por ejemplo, una sesión de Cowork) no pasan por ellos. Lo que de verdad protege `main` y producción es el CI con el ruleset:
- PR obligatorio;
- 7 checks requeridos;
- sin force-push;
- nadie con permiso para saltárselo.

## 2. Controles

### 2.1 Tipos, lint y build

| | |
|---|---|
| Hace cumplir | `typecheck`, ESLint con 0 errores, formato, `build` y presupuesto de peso |
| Dónde | CI (check requerido «Lint, Typecheck, Test & Build», ya existente). Hook de cierre: typecheck y ESLint de los archivos tocados antes de que Claude dé la tarea por terminada |
| Costo | El hook tarda unos 10 a 15 s, y solo cuando hay cambios de código sin commit |
| Probado | `calidad-hooks.test.ts`: sin cambios no corre; en verde deja cerrar; un error de tipos no deja cerrar y explica cuál; ESLint solo recibe los archivos tocados; con `stop_hook_active` no entra en ciclo |
| No garantiza | El hook de cierre frena **una vez**: si el fallo no viene del cambio, Claude puede cerrar avisándolo. Tampoco corre `build` (es caro): eso queda para el CI |

### 2.2 Regresión de cálculos financieros

| | |
|---|---|
| Hace cumplir | Valores dorados de `formatMoney`, `formatDecimal`, `formatPercent`, `parseMonto`, FX y su tabla de respaldo, `sumarEnMoneda`, meses de colchón, rendimiento periódico, amortización (cuota, calendario, aporte extra y extra necesario) y Libre para gastar. Además, el simulador `npm run sim` sobre la base fresca del job de migraciones |
| Dónde | `tests/unit/regresion-financiera.test.ts`, dentro de `vitest` (check principal). El simulador corre en el job «Migraciones aplican en BD fresca» y se comprueba que no se haya saltado |
| Costo | Segundos para los casos dorados. El simulador agrega unos minutos a un job que ya levanta Supabase |
| Probado | Los valores se fijaron desde `main` y se verificaron a mano donde hay fórmula: la cuota de ₡1.000.000 al 1 % mensual en 12 meses da ₡88.848,79, y Libre para gastar da 1.000.000 − 440.000 − 0 = 560.000. No usa snapshots, así que ningún `-u` lo reescribe. El hook pide confirmación para editarlo |
| No garantiza | Solo cubre los cálculos con caso dorado. Un cálculo nuevo necesita su propio caso. El simulador valida invariantes, no cada pantalla |

### 2.3 Tokens de diseño

| | |
|---|---|
| Hace cumplir | En código v2 (`m/components/v2`, `m/lib`, `(web-v2)`, `*-v2.*`, `/v2/`) **bloquea** colores sueltos (hex, `rgb`, `hsl`, `oklch`) y fuentes fijas. Fuera de v2 lo mismo es **aviso**. `text-transform: uppercase` siempre es aviso (posible ceja innecesaria) |
| No marca | La definición de un token (`--nombre: #…`), `var()`, `color-mix` con tokens, selectores de id (`#fab`), anclas (`href="#add"`) ni comentarios. Tampoco los archivos que definen tokens o necesitan colores literales: `tokens.css`, `globals.css`, `mockup-v2*.css`, `theme.ts` de gráficos, correos e imágenes OG |
| Dónde | `scripts/calidad/revisar-tokens.mjs`. Corre en el CI sobre el diff del PR, en el hook al editar y en el de cierre |
| Probado | `calidad-tokens.test.ts`: casos que bloquean, que avisan y que deben pasar |
| No garantiza | Que se use el token **correcto**: un `var(--neg)` donde va `var(--pos)` pasa. Tampoco revisa espaciados ni radios. Eso queda en manos de `disenador-principal` |

### 2.4 Texto visible (anti-AI-slop y escritura)

| | |
|---|---|
| Bloquea | Emojis, tuteo (`tienes`, `puedes`, `quieres`, `tú`, `regístrate`…), texto de relleno (`lorem`, `TODO` en mayúsculas) y festejos («¡Increíble!», «¡Felicidades!» con signos de exclamación) |
| Avisa | Dos o más «·» en una cadena (heredado, `E2-02`), raya larga en medio de la prosa y flechas decorativas |
| Nunca marca | ₡, $, %, −, ≈, decimales, rangos (1–3), «—» como «sin dato», un «·» suelto, «…», «», ©, «tu plan», «La app crea tu presupuesto», «todo» en minúscula y «¡Listo!» |
| Qué mira | Lo que ve la persona: el texto JSX, los atributos de texto (`aria-label`, `title`, `placeholder`, props como `titulo`) y las cadenas de los `.tsx` y de los módulos de textos (motores `*-v2.ts`, avisos y correos) |
| Qué no mira | Comentarios, `className`, imports, tipos, comparaciones, `console`, errores de desarrollo, pruebas, `/dev` ni los prompts de `src/lib/ai` |
| Dónde | `scripts/calidad/revisar-texto.mjs`, con el parser de TypeScript ya instalado. Corre en el CI sobre el diff del PR, en el hook al editar y en el de cierre |
| Probado | `calidad-texto.test.ts`: 16 casos que deben pasar, 7 que bloquean, 3 avisos y los casos de alcance |
| No garantiza | El tono, la jerarquía ni que un texto sea útil: es una revisión de palabras. Las formas de «tú» que coinciden con la tercera persona («revisa», «crea») no se marcan a propósito. Eso lo revisa `revisor-anti-slop` |

### 2.5 Accesibilidad

| | |
|---|---|
| Hace cumplir | axe con WCAG 2.2 AA (`wcag22aa`) en los 15 specs que usan axe. Las etiquetas viven en un solo lugar, `tests/a11y/etiquetas-axe.ts` |
| Dónde | E2E a11y (los 2 checks requeridos) y E2E nav-v2 |
| Costo | No agrega tiempo |
| Probado | `calidad-guardas.test.ts` exige que todo spec con axe importe las etiquetas compartidas y que incluyan `wcag22aa` |
| No garantiza | axe detecta en promedio un tercio de los problemas de WCAG. No reemplaza el teclado, el lector de pantalla ni `revisor-accesibilidad`. Si `wcag22aa` saca violaciones que ya existían, se le reportan a Memo antes de que el check bloquee `main`, y él decide si se corrigen o se registran |

### 2.6 Comportamiento responsivo

| | |
|---|---|
| Hace cumplir | Sin scroll horizontal y sin texto cortado sin elipsis. En web: `/`, `/faqs`, `/login`, `/dashboard`, `/gastos`, `/transacciones`, `/patrimonio` y `/configuracion` a 320, 390 y 1280 px. En `/m` v2: `/m`, gastos, metas, deudas, inversiones, patrimonio y configurar a 320 y 390 px |
| Dónde | `responsivo-web.spec.ts` en E2E a11y. `responsivo-movil-v2.spec.ts` en E2E nav-v2, que construye con la bandera: si se saltara allí, `verificar-bandera-nav.mjs` hace fallar el job |
| Costo | De 2 a 3 minutos, repartidos entre los jobs |
| Probado | En local, sobre las rutas públicas (`RESPONSIVO_SOLO_PUBLICAS=1`). Las rutas con sesión y `/m` v2 se prueban en el CI del PR |
| No garantiza | Que el diseño se vea bien: mide desbordes, no estética. No cubre todas las rutas. Para ver el resultado está `cartera-visual-qa` |

### 2.7 Regresión visual

| | |
|---|---|
| Hace cumplir | Lo existente: capturas de la rama y de `main`, diff y aprobación **humana** en `qa/visual-aprobado.json` (check «Diff visual»). Lo nuevo: |
| | - ningún workflow actualiza líneas base (`--update-snapshots`, `-u`), corre `aprobacion.mjs`, escribe en `qa/visual-aprobado.json` ni hace commit o push; |
| | - el hook pide confirmación antes de `-u`, de `aprobacion.mjs` y de editar `visual-aprobado.json` o `__snapshots__` |
| Probado | `calidad-guardas.test.ts` y `calidad-hooks.test.ts` |
| No garantiza | Que quien aprueba un diff lo haya mirado. Las capturas todavía no usan las banderas v2: eso es B-02 (M2), aprobado como tarea aparte |

### 2.8 Información sensible

| | |
|---|---|
| Bloquea | Archivos que no se versionan nunca:<br>- `.env*` (salvo `.example`);<br>- `.p8`, `.pem`, `.p12`, `.key`, `.jks`, `.mobileprovision` y certificados;<br>- `keystore.properties`, `google-services.json`, `GoogleService-Info.plist` y credenciales de servicio.<br><br>Secretos con forma conocida:<br>- Stripe, AWS, GitHub, Anthropic, OpenAI, Slack, Supabase, Resend y Google;<br>- llaves privadas;<br>- JWT con rol `service_role`;<br>- valores asignados a variables secretas.<br><br>Datos personales:<br>- correos de proveedores personales;<br>- teléfonos +506;<br>- tarjetas que pasan Luhn (salvo las de prueba de Stripe);<br>- cédulas;<br>- IBAN de Costa Rica |
| Avisa | Un JWT que no es de servicio y correos de otros dominios |
| Excepción visible | Un dato personal **sintético** pasa con `qa-permitir-dato: <motivo>` en la misma línea. Los secretos no tienen excepción |
| Dónde | `scripts/calidad/revisar-secretos.mjs`, en el CI sobre el diff del PR. Además, el guardián de secretos (hook) niega leer o escribir `.env*`, llaves y certificados, comandos que exponen secretos (`cat .env.local`, `vercel env pull`, `printenv`) y escribir contenido con forma de secreto |
| Probado | `calidad-secretos.test.ts`. Los secretos de prueba se arman al correr el test, así que el repo no lleva ninguno literal. También `calidad-hooks.test.ts` |
| No garantiza | Que no se filtre un secreto con forma desconocida ni un dato personal escrito en prosa. Complementa el secret scanning y la push protection de GitHub (activos) y `higiene-repo-publico.test.ts`; no los reemplaza |

### 2.9 Cambios no autorizados en producción

| | |
|---|---|
| Niega | - Push a `main`.<br>- Force-push sin lease.<br>- `--no-verify`.<br>- `gh pr merge --admin`.<br>- Cambios al ruleset.<br>- `vercel --prod`, `promote`, `rollback`, `alias` y `env`.<br>- `supabase db push`, `link`, `migration repair`, `secrets` y `functions deploy`, y cualquier `--linked`, `--project-ref` o `--db-url`.<br>- `psql` contra Supabase.<br>- `git clean -f` y `git stash -u` |
| Pide confirmación | - Commit, push a otras ramas, merge, rebase, reset, tag y borrado de ramas.<br>- Force-push con lease.<br>- Crear, cerrar o mergear PR.<br>- Escrituras en la API de GitHub.<br>- Deploy sin `--prod`.<br>- Cambios de dependencias.<br>- Editar workflows, `.claude/settings.json`, los hooks, `scripts/calidad`, migraciones, casos dorados y aprobaciones visuales.<br>- Herramientas MCP que escriben en Supabase (incluido `execute_sql`), Vercel, Stripe o GitHub |
| Dónde | El guardián de producción (hook PreToolUse). Del lado del CI, `calidad-guardas.test.ts` exige que ningún workflow despliegue, migre producción o escriba en el repo, y que los 7 checks requeridos sigan existiendo con su nombre exacto |
| Probado | `calidad-hooks.test.ts`: 14 casos que se niegan, 12 que piden confirmación, 9 sobre los que no opina, archivos y MCP. Además, una prueba real en una sesión de Claude Code (sección 5) |
| No garantiza | - No cubre a quien no use Claude Code en este repo.<br>- `git push origin HEAD` estando en `main` no se puede ver desde el comando; lo frena el ruleset.<br>- Los hooks leen el comando como texto: algo ofuscado a propósito puede pasar; también lo frena el ruleset.<br>- El ruleset no está en el código y la guarda no puede verlo: si alguien lo cambia en GitHub, ningún test lo nota |

## 3. Comandos

```bash
npm run calidad          # tu rama contra main + lo sin commit (bloquea con salida 1)
npm run calidad:todo     # informe del árbol entero (no bloquea)
node scripts/calidad/calidad.mjs --trabajo   # solo lo sin commit
npx vitest run tests/unit/calidad-*.test.ts tests/unit/regresion-financiera.test.ts
```

## 4. Hallazgos que dejó la línea base (25-dic)

Salen de `npm run calidad:todo`. Son del código que ya existe, no bloquean nada y no se tocaron. Para que bloqueen, alguien tiene que agregar o cambiar esas líneas.

| # | Hallazgo | Propuesta |
|---|---|---|
| F-1 | `formatPercent` usa punto decimal y guion («5.2%», «-12.5%»), mientras `formatDecimal` y `formatMoney` usan coma y el signo menos tipográfico | Decidir si se alinea con la casa. Cambia texto visible en varias pantallas |
| F-2 | `parseMonto("2 mil")` devuelve 2: un monto escrito en palabras se lee en silencio como otro valor | Revisar con `revisor-integridad-financiera`. Se dejó fuera de los casos dorados para no congelar el defecto. **M5 · PR 3:** en los campos de la app lo corrige `leerMontoTecleado` («2 mil» es 2.000; otra palabra es un error con nombre), sin cambiar `parseMonto`, que siguen usando bancos y CSV |
| F-3 | 11 correos de proveedores personales en docs, pruebas, una migración y la ingesta de correo, en un repo público | Revisar uno por uno: sustituir por dominios de ejemplo o justificar |
| F-4 | 5 líneas con formato de IBAN en las muestras de prueba de los bancos | **Hecho (26-dic):** las muestras de prueba son sintéticas y `tests/unit/higiene-repo-publico.test.ts` lo exige |
| F-5 | 149 tuteos en texto visible, sobre todo en el kit anterior y en web | Se corrigen al portar a v2 (M4 y M7) |
| F-6 | 7 emojis o pictogramas (⚠, ⚙, ✉, 🔒, 📷) usados como íconos | Cambiarlos por íconos de Lucide cuando se toquen esas pantallas |
| F-7 | 18 colores sueltos en código v2 | Tokenizarlos en M3 (B-23) |
| F-8 | En `/faqs`, una respuesta con una búsqueda de Gmail larga y sin cortes («from:…@… after:…») se sale de su caja a 320 y 390 px cuando se abre | Permitir el corte de palabras largas (`overflow-wrap: anywhere`) en las respuestas. Es un cambio de interfaz chico |

| F-9 | En la web anterior, a 320 px, `/dashboard`, `/gastos` y `/transacciones` tienen scroll horizontal (20 a 63 px) | Registrado como defecto conocido en `responsivo-web.spec.ts` (decisión de Memo). Se corrige en M4 u M8 |
| F-10 | En `/patrimonio`, a 320 px, los nombres de las inversiones no caben en su caja | Igual que F-9 |
| F-11 | En `/m` v2, a 320 px, se cortan «Compromisos» en Hoy y «Configuración» en Configurar. A 390 px se ven bien | Registrado como defecto conocido en `responsivo-movil-v2.spec.ts` (decisión de Memo). Se corrige en M4 |

| F-12 | En `/m/patrimonio`, a 390 px, el botón «+» tapa parte de la leyenda de «Composición de activos», y el texto dice «Lo que tienes» (tuteo). Visto en la captura del CI | Corregir en M4 |

## 5. Verificación (25-dic)

| Prueba | Resultado |
|---|---|
| Pruebas nuevas (`calidad-*`, `regresion-financiera`) | ✅ 6 archivos y 230 pruebas, con casos que pasan y que fallan para cada control. También pasan `ci-guards` y `higiene-repo-publico` |
| Suite completa, formato, lint, typecheck y `npm run calidad` | ✅ En verde. Los hooks pasan ESLint con `--no-ignore`, porque `.claude/` está fuera del lint del repo |
| Claude Code real (2.1.358, sesión nueva en el worktree) | ✅ Niega `git push --force`, `git commit --no-verify`, `supabase db push` y leer `.env.local`. Pide confirmación para `git commit`, que en modo no interactivo termina rechazado. Un archivo v2 nuevo con «Tienes», 🎉 y `#378451` volvió a Claude como bloqueo, y Claude lo corrigió a «Tenés» y `var(--accent)` |
| Hook de cierre, real | ✅ Con un error de tipos no deja cerrar y cita el `TS2322`. Sano, deja cerrar. Con `stop_hook_active`, no opina |
| Responsivo, local (Chrome del Mac, rutas públicas) | ✅ `/`, `/faqs` y `/login` a 320, 390 y 1280 px. La prueba de la medición detecta scroll horizontal, texto cortado y desborde, y no marca elipsis, scroll propio, `<details>` cerrado, texto solo para lector de pantalla ni recorte de líneas |
| axe con `wcag22aa`, local (rutas públicas) | ✅ 0 violaciones nuevas en `/`, `/faqs`, `/login` y `/m/login`. Las de 2.1 ya existían (contraste y `meta-viewport`, doc `14`) |
| CI del PR #1155, primera corrida | ✅ Diff de calidad con 0 bloqueos; simulador 6 de 6; axe con `wcag22aa` sin violaciones nuevas. El chequeo responsivo encontró F-9 y F-10, que ya existían, y falsos positivos en las píldoras `.mk-pl`: su `::after` agranda el área de toque y `scrollWidth` lo contaba. Se corrigió midiendo la posición del texto |
| CI del PR #1155, segunda corrida | ✅ Las píldoras ya no se marcan. F-9 y F-10 quedan confirmados como defectos conocidos. Aparece F-11 en `/m` a 320 px. El diff visual marcó 1 de 200 capturas (`/m/patrimonio`, claro, 390 px), probablemente por los 3 commits que entraron a `main` después del punto de partida de la rama: se resuelve rebasando |
| CI del PR #1155, tras el rebase | ✅ 6 de los 7 checks requeridos, F-11 incluido. El diff visual reprobó 1 píxel de `/m/patrimonio` (claro, 390 px): suavizado de las esquinas de una píldora, sin cambios de texto, posición ni tamaño. Memo lo aprobó por escrito y quedó en `qa/visual-aprobado.json` |
| En el CI del PR (final) | Las rutas con sesión, `/m` v2 con la bandera, `npm run sim` y el diff de calidad. Si algo de lo que ya existe falla allí, se le reporta a Memo antes de que bloquee `main` |

Un hook de otro plugin del Mac frenó una vez por sesión la primera herramienta con este aviso: Node 24.16.0 tiene vulnerabilidades altas y conviene actualizar a 24.22.1 o posterior. No es de este repo y no se verificó por separado.
