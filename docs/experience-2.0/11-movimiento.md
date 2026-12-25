# 11 · Movimiento

La regla aplicable está en `.claude/rules/movimiento-e-interaccion.md`.

## Vocabulario actual (`cartera.css`)

| Animación | Duración y curva | Uso |
|---|---|---|
| `rise` | 0,8 s `--ease` | Entrada de bloques al abrir una pantalla |
| `grow` | 0,9 s `--ease` | Barras que se llenan |
| `pop` | 0,5 s `--spring` | Confirmación puntual (un sobre que avanza) |
| `inA`, `inB` | 0,2 s `--ease` | Entrada de una vista desde su lado |
| `rvA`, `rvB` | 1 s `--ease` | Trazo de líneas (el ritmo) |
| Hoja `mk-mv` | `transform` 0,55 s `--spring` | Hoja inferior con la app detrás |
| Cifra que rueda | `@number-flow/react` | La cifra principal al cambiar |

## Criterios

- Las interacciones chicas van entre 100 y 250 ms.
- Las entradas y los trazos son más largos porque cuentan algo: cómo se llenó el mes.
- **Pendiente de medir (M8):** la duración de `rise`, de 0,8 s, en un dispositivo real. Si se siente lenta, se acorta sin cambiar la curva.
- Movimiento reducido: estado final sin animar. QA: `QA_SIN_ANIMACION`.
- **Háptica (nativo):** puente de hápticos del shell (`fb794c91`). Vibra solo con el «ok» del servidor y nunca ante un error (`4281c47e`).
