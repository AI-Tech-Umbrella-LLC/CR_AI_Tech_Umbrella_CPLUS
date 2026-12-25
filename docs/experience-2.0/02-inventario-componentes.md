# 02 · Inventario de componentes

Corte `21a9fb8c`. La clase indica qué hacer con cada grupo en la 2.0: PRESERVE, REFINE, ELEVATE, REBUILD (requiere aprobación) o EXTEND.

## A. Kit v2 de `/m`: la dirección vigente

Ubicación: `src/app/(mobile)/m/components/v2/` (63 archivos), con su lógica pura en `m/lib/` (72 archivos). Estilos en `mockup-v2.css` (generado desde `cartera.css`, no se edita a mano), `mockup-v2-vivo.css` (lo que una pantalla viva necesita y un artboard no) y `escritorio-v2.css`.

| Grupo | Componentes | Clase | Nota |
|---|---|---|---|
| Armazón | `pantalla-v2`, `vistas-nav-v2`, `vistas-v2`, `selector-de-mes-v2`, `ojo-de-montos`, `boton-registrar-v2`, `ayuda-v2` | REFINE | Las pestañas no avisan que hay más (E-05). |
| Hojas y avisos | `hoja-v2` (`HojaV2`, `useAvisoV2`), `aviso-pendiente-v2` | PRESERVE | Patrón único de edición: `inert`, `aria-hidden` y foco. |
| Cifras y gráficos | `cifra-que-rueda-v2`, `ritmo-explorable-v2`, `grafico-explorable-v2`, `como-ha-crecido-v2`, `el-camino-v2`, `serie-del-dolar-v2`, `glifo-v2` | REFINE | Medir en un dispositivo real y en tooltips de escritorio. |
| Hoy | `hoy-panel-v2`, `hoy-acciones-v2`, `hoy-progreso-v2`, `hoy-arranque-v2`, `accion-v2`, `accion-v2-botones` | REFINE | El núcleo más pesado (599 kB, E-07). |
| Flujo | `flujo-resumen-v2`, `flujo-gastos-v2`, `flujo-sobre-v2`, `flujo-ingresos-v2`, `flujo-transacciones-v2`, `flujo-recurrentes-v2`, `lista-de-movimientos-v2`, `cargo-que-se-repite-v2` | PRESERVE | |
| Planes | `planes-metas-v2`, `planes-deudas-v2`, `planes-fondos-v2`, `simulador-de-meta-v2`, `ver-los-pagos-v2` | PRESERVE | |
| Patrimonio | `patrimonio-resumen-v2`, `patrimonio-inversiones-v2`, `patrimonio-proteccion-v2`, `patrimonio-libertad-v2`, `patrimonio-indicadores-v2`, `posicion-v2`, `ver-las-posiciones-v2`, `clase-de-activos-v2`, `ficha-con-polizas-v2`, `pregunta-de-proteccion-v2`, `agregar-poliza-v2` | PRESERVE | |
| Edición en hojas | `meta-v2`, `deuda-v2`, `fuente-v2`, `ajustar-sobre-v2`, `ajustar-liquidez-v2`, `posicion-tocable-v2`, `estilo-de-vida-v2`, `monitor-de-fondos-v2`* | EXTEND | Faltan las altas de entidades (crear meta, deuda, inversión, póliza). |
| Asesor | `asesor-v2`, `conversaciones-v2` | REFINE | Alinear sus tarjetas con las hojas v2. |
| Registrar | `registrar-v2` | PRESERVE | |
| Cuenta y acceso | `cuenta-v2`, `cuenta-ajustes-v2`, `acceso-v2`, `acceso-con-correo-v2` | EXTEND | Mockups nuevos para Configurar, perfil, plan, alta y restablecer. |

\* Está en una rama local de la nube, todavía sin subir.

## B. Kit móvil anterior «Cristal Cálido» (clases `m-`)

Ubicación: `src/app/(mobile)/m/components/` y `mobile.css` (4.690 líneas).

| Grupo | Componentes | Clase | Nota |
|---|---|---|---|
| Formularios | `form-kit/`: `bottom-sheet`, `confirm-dialog`, `fab`, `fields` (incluye `MoneyField` y `DateField`), `form-shell`, `plus-choice-sheet`, `swipe-row`, `toast` | ELEVATE | Sus campos los usan las pantallas «Administrar». Hay que pasarlos al lenguaje v2, sin reescribir la validación. |
| Contenido | `content-kit/`: `chip`, `content-card`, `data-row`, `empty-state`, `metric-grid`, `progress`, `section-header`, `summary-card`, `vs-mes` | ELEVATE | `metric-grid` es la grilla de 4 KPI repetida. |
| Hoy anterior | `home-cards/`, `home-carousel`, `mobile-intro`, `mobile-rhythm-nudge` | Retirar al cerrar las pantallas sin mockup | Ya no se ve con el shell v2. |
| Cabecera | `mobile-header`, `mobile-menu`, `mobile-bell`, `nucleo-tabs-movil` | ELEVATE | La usan `loading.tsx` y las pantallas «Administrar». |
| Acceso | `mobile-login-form`, `mobile-signup-form`, `mobile-reset-form`, `mobile-google-button`, `mobile-apple-button`, `teclado-auth` | ELEVATE | Alta y restablecer con mockup nuevo. Login ya está en v2. |
| Plataforma | `armazon-app`, `android-back-handler`, `app-lock-*`, `push-bootstrap`, `purchases-bootstrap`, `widget-snapshot-writer`, `invitacion-push`, `ver-planes-*` | PRESERVE | Integración nativa: no es interfaz visual. |
| Planes | `candado-plan`, `aviso-puerta-crecimiento`, `m-panel-bloqueado` | REFINE | Unificar con el paywall nuevo. |

## C. Web anterior (`(dashboard)`, `styles/tokens.css`)

Con `WEB_V2` encendida, 17 rutas web redirigen a `/m`. Siguen vivas sin redirección `/suscripcion` (ya con la interfaz nueva), `/configurar`, `/bienvenida`, `/empezar`, `/signup`, `/invitacion/*` y `/deudas/[id]`.

| Grupo | Ubicación | Clase |
|---|---|---|
| Primitivas | `components/ui/` (14: button, card, input, modal, toast, badge…) | PRESERVE mientras se usen. No sumar uso nuevo. |
| Lectura | `components/lectura/` (section-header, breakdown-card, insight-list, action-strip) | Retirar con las rutas web (decisión 8: 301 al final). |
| KPI | `components/kpi/` (kpi-card, kpi-hero, meter, sparkline, delta-chip) | Igual que la fila anterior. |
| Gráficos | `components/charts/core/` (Recharts 3, tooltip, leyendas, treemap, calendario propio) | PRESERVE: la usa v2. |
| Layout | `components/layout/` (sidebar, sidebar-v2, topbar, topbar-v2, command-palette, bottom-nav, period-control, currency-switch) | `command-palette`: PRESERVE. El resto se retira con las rutas web. |
| Compartidos | `components/shared/` (help-tip, tooltip-layer, states, route-error, upgrade-prompt…) | `help-tip` y `tooltip-layer`: PRESERVE. |
| Auth | `components/auth/auth-shell.tsx` con `BrandMark` (la «C» negra heredada) | ELEVATE: alinear con el acceso v2 y la regla del isotipo. |

## D. Marketing (`components/marketing/v3/`)

Landing, FAQ y `/empezar`, con un lenguaje propio y aprobado: **PRESERVE**. Lo que sí entra en la 2.0 es que el paso de la landing a la app (`/empezar` → `/bienvenida`) se vea coherente con v2. Eso es REFINE.

## E. Dependencias de interfaz

| Dependencia | Uso en `src` | Clase |
|---|---|---|
| `recharts` | 9 archivos | PRESERVE (decisión 4b) |
| `@number-flow/react` | La cifra que rueda | PRESERVE |
| `radix-ui` | 3 archivos | PRESERVE |
| `three` | 1 archivo (escena de la landing) | PRESERVE |
| `lucide-react`, `@tabler/icons-react`, `motion` | 0 importaciones | REFINE: quitar, con aprobación |
| `class-variance-authority`, `tw-animate-css` | 3 archivos | REFINE: revisar si siguen haciendo falta |

## F. Tokens

Hay tres copias con la misma paleta:

| Archivo | Kit | Lienzo de fondo | Verde positivo |
|---|---|---|---|
| `src/styles/tokens.css` | Web anterior | `#f4f2ec` | `--pos-texto #32784a` |
| `src/app/(mobile)/m/mobile.css` | Kit anterior | `#f1efe8` | — |
| `src/app/(mobile)/m/mockup-v2.css` | v2 | `#f1efe8` | `#2f7346` |

Clase: **ELEVATE** (E-02). Una sola fuente generada, sin cambiar la paleta.
