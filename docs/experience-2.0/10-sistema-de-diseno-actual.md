# 10 · Sistema de diseño actual (estado real)

**Fuente de verdad visual:** `docs/cartera-plus-redesign/mockups/cartera.css`. Se porta con `scripts/design/portar-mockup.mjs` a `src/app/(mobile)/m/mockup-v2.css`.

El blueprint de septiembre (`docs/cartera-plus-redesign/04-design-system.md`) queda como antecedente.

## Lo que está tokenizado hoy

| Familia | Tokens | Dónde |
|---|---|---|
| Color, claro y oscuro | `--canvas`, `--surface`, `--s2`, `--s3`, `--text`, `--muted`, `--dim`, `--accent`, `--pos`, `--neg`, `--warn`, `--info` y sus `-s` suaves; `--c1..c6` para gráficos | `cartera.css`, también en `mobile.css` y `tokens.css` con otros nombres |
| Materiales | `--glass`, `--glass-b`, `--line` | `cartera.css` |
| Elevación | `--e1` (tarjeta), `--e3` (hoja) | `cartera.css` |
| Movimiento | `--ease` `cubic-bezier(.2,0,0,1)`, `--push`, `--spring` (curva `linear()`); animaciones `rise`, `grow`, `pop`, `inA`, `inB`, `rvA`, `rvB` | `cartera.css` |
| Tipografía (familias) | `--font-display` (Sora), `--font-body` (Manrope), `--font-mono` (Space Mono) | `tokens.css` y `next/font` |

## Lo que NO está tokenizado (valores escritos en cada regla)

- **Tamaños de letra:**
  - en cejas y etiquetas: 11, 11,5, 12,5, 13 y 13,5 px;
  - en titulares: 15, 22 y 30 px;
  - en cifras: 34, 38 y 46 px.
- **Espaciado:** 14 px entre bloques, 16 px en tarjetas, 20 px de margen lateral.
- **Radios:** 999 px en píldoras y anillos, 22 px en tarjetas, 16 px en botones, 14 px en campos, 34 px en hojas.
- **Estados:** foco, presionado y deshabilitado, resueltos componente por componente.

Consolidar esto es la etapa **M3** (brecha E-02):

- una escala de tipo, una de espacio y una de radio;
- estados con nombre;
- todo con el mismo valor que hoy, para que v2 no cambie;
- `tokens.css` y `mobile.css` leen de esa fuente como alias.

## Diferencias entre las tres copias

| Token | Web anterior | Kit anterior | v2 |
|---|---|---|---|
| Lienzo | `#f4f2ec` | `#f1efe8` | `#f1efe8` |
| Verde positivo | `--pos-texto #32784a` | — | `--pos #2f7346` |
| Gris secundario | `--text-muted #625e57` | `--text-muted #625e57` | `--muted #625e57` |

## Marca

- Wordmark CARTERA+ en Sora, nunca en itálica, con el `+` en `#378451`.
- El isotipo C+ es el de `landing.tsx` y no va junto al nombre escrito.
