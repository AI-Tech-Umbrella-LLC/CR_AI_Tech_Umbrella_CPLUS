# Changelog · CARTERA+ Experience 2.0

Cambios del programa, del más nuevo al más viejo. Cada entrada incluye:
- la fecha;
- la etapa;
- qué cambió;
- PR o rama;
- la evidencia.

## 26-dic-2026 · Fuera de etapa (EXTEND, aprobado por David)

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

## 26-dic-2026 · M5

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
