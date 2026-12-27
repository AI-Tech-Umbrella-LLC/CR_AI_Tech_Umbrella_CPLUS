# 11 · Movimiento

**El sistema vigente es el movimiento firma del doc 21** (`21-movimiento-firma.md`, M5 · paso 15): los tokens `--mov-*`, los estados de interacción, la háptica, la vitrina `/m/dev/movimiento` y la medición. Este documento queda como el inventario del mockup del que salió.

La regla aplicable está en `.claude/rules/movimiento-e-interaccion.md`; la skill, en `.claude/skills/cartera-motion/`.

## Vocabulario heredado del mockup

| Animación       | Duración y curva              | Uso                                                                                                                                          | Token del doc 21   |
| --------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `rise`          | 0,8 s `--ease`, `scaleY`      | Las columnas que suben en los gráficos de barras verticales (`.mk-vb i`). No es la entrada de bloques: así lo decía este documento por error | `--mov-columnas`   |
| `grow`          | 0,9 s `--ease`                | La barra que se llena; en v2 se dibuja con un recorte (`clip-path`), no con el ancho                                                         | `--mov-progreso`   |
| `pop`           | 0,5 s `--spring`              | La confirmación puntual de un valor                                                                                                          | `--mov-exito`      |
| `inA`, `inB`    | 0,2 s `--ease`                | La subvista que entra desde su lado                                                                                                          | `--mov-subvista`   |
| `rvA`, `rvB`    | 1 s `--ease`                  | El trazo de líneas (el ritmo del mes)                                                                                                        | `--mov-trazo`      |
| Hoja `mk-mv`    | `transform` 0,55 s `--spring` | La hoja inferior con la app detrás                                                                                                           | `--mov-hoja`       |
| Página `.mk-pg` | `transform` 0,42 s `--push`   | La pantalla que entra de costado                                                                                                             | `--mov-navegacion` |
| Cifra que rueda | `CifraQueRuedaV2`             | La cifra principal al cambiar                                                                                                                | —                  |

## Criterios

- Las interacciones chicas van entre 100 y 250 ms; las excepciones están justificadas en el doc 21 (§3).
- `rise` se midió en el PR 4 del paso 15 (doc 21, §5). La sensación en el teléfono real se confirma con el build de prueba.
- Movimiento reducido: estado final sin animar. QA: `QA_SIN_ANIMACION`.
- **Háptica (nativo):** `vibrar()` de `src/lib/capacitor/haptica.ts`, en tres momentos (doc 21, §3). Nunca ante un error.
