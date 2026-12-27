# Vocabulario de movimiento

Los tokens viven en `docs/cartera-plus-redesign/mockups/tokens-semanticos.css` (generados a `tokens-semanticos-v2.css`). Cada uno es duración y curva juntas: se usa entero, `transition: transform var(--mov-presion-sube)`. Con «Reducir movimiento» (la del sistema o el ajuste de la app) todos valen `0s linear`.

## Tokens `--mov-*`

| Interacción      | Token                                                                                                       | Valor                               | Notas                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------- |
| Pasar el mouse   | `--mov-hover`                                                                                               | 120 ms `--ease`                     | Solo dentro de `@media (hover: hover) and (pointer: fine)`                                |
| Foco             | `--mov-foco`                                                                                                | 100 ms `--ease`                     | El anillo se funde; su lugar no se anima                                                  |
| Presionar        | `--mov-presion-baja` / `--mov-presion-sube`                                                                 | 90 ms `--ease` / 200 ms `--spring`  | Baja en `:active`, sube con resorte                                                       |
| Selección        | `--mov-seleccion`                                                                                           | 200 ms `--spring`                   | La píldora de vistas conserva `--mov-seleccion-vistas` (0,5 s)                            |
| Menú             | `--mov-menu-abre` / `--mov-menu-cierra`                                                                     | 160 / 110 ms `--ease`               | Cerrar es más rápido que abrir                                                            |
| Navegación       | `--mov-navegacion` / `--mov-subvista`                                                                       | 420 ms `--push` / 200 ms `--ease`   |                                                                                           |
| Ayuda contextual | `--mov-tooltip` + `--mov-tooltip-espera`                                                                    | 150 ms + 300 ms de espera con mouse | Hoy se abre al tocar o hacer clic, sin espera; la espera queda para la apertura con mouse |
| Popover          | `--mov-popover`                                                                                             | 180 ms `--ease`                     |                                                                                           |
| Diálogo modal    | `--mov-modal` + `--mov-velo`                                                                                | 220 ms `--spring` + 300 ms          | Reservado: en v2 la confirmación es una hoja (`--mov-hoja`)                               |
| Hoja inferior    | `--mov-hoja`                                                                                                | 550 ms `--spring`                   | Excepción justificada                                                                     |
| Validación       | `--mov-validacion`                                                                                          | 150 ms `--ease`                     | Sin temblor                                                                               |
| Acción exitosa   | `--mov-exito`                                                                                               | 500 ms `--spring` (`pop`)           |                                                                                           |
| Progreso         | `--mov-progreso` / `--mov-progreso-cambio`                                                                  | 900 ms `--ease` / 700 ms `--spring` | Cuentan un cambio                                                                         |
| Columnas         | `--mov-columnas`                                                                                            | 800 ms `--ease` (`rise`)            | Las barras verticales; no es la entrada de bloques                                        |
| Trazo            | `--mov-trazo`                                                                                               | 1 s `--ease`                        |                                                                                           |
| Carga            | `--mov-carga` / `--mov-carga-pulso`                                                                         | 200 ms / 1,4 s `--ease`             |                                                                                           |
| Expandir         | `--mov-expandir`                                                                                            | 220 ms `--ease`                     | `grid-template-rows` de 0fr a 1fr                                                         |
| Arrastrar        | `--mov-arrastre-suelta`                                                                                     | 420 ms `--push`                     | Bajo el dedo sin transición; al soltar                                                    |
| Sueltos          | `--mov-velo`, `--mov-aviso`, `--mov-boton-flotante`, `--mov-interruptor`, `--mov-color`, `--mov-desenfoque` |                                     | Los del mockup, con nombre                                                                |

## Las animaciones con nombre

`rise` (columnas), `grow`/`mkm-llena-redonda` (barra), `pop` (éxito), `inA`/`inB` (subvista), `rvA`/`rvB` (trazo), `mkv-push` (página), `mks-abre`/`mks-se-va` (menú y popover), `mks-late` (pulso del esqueleto), `mkm-funde` (carga), `mkm-aparece` (error), `mkm-foco` (anillo). Una nueva solo con necesidad, en `movimiento-v2.css`.

## Movimiento reducido (patrón)

No hace falta escribirlo en cada regla: los tokens ya valen 0. En el script:

```ts
const reducir =
  document.documentElement.hasAttribute("data-reducir-movimiento") ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
```

Si `reducir` es verdadero, se salta directo al estado final.

## Háptica

```ts
import { vibrar } from "@/lib/capacitor/haptica";
vibrar("seleccion"); // se eligió una opción o se cruzó un umbral
vibrar("guardado"); // éxito, solo con el «ok» del servidor
vibrar("toque"); // la app respondió (el nudge del ritmo)
```

Nunca ante un error ni en un botón común. `tests/unit/haptica.test.ts` lista cada lugar donde vibra la app: uno nuevo se decide y se agrega ahí.
