# Checklist de diseño CARTERA+

## Jerarquía
- [ ] Una cifra principal (Sora 700, tabular) con su etiqueta y su veredicto.
- [ ] Una sola acción principal (`mk-btn` o el «+»), y las secundarias como píldoras o enlaces.
- [ ] No hay título y subtítulo que digan lo mismo.

## Tipografía (valores actuales de `cartera.css`)

| Uso | Valor |
|---|---|
| Titular | 30 px, Sora 700 |
| Sección | 15 px, Sora 600 |
| Hoja | 22 px |
| Cifra grande | 46 px, que baja a 38 px |
| Cuerpo | 15 px, Manrope 500 |
| Secundario | 13 px |
| Etiqueta | Space Mono 11 px, solo donde el mockup la usa (`E2-02` a refinar) |

## Espacio y forma

| Elemento | Valor |
|---|---|
| Margen lateral | 20 px |
| Entre bloques | 14 px |
| Dentro de una tarjeta | 16 px |
| Radio de tarjeta | 22 px |
| Radio de botón | 16 px |
| Radio de campo | 14 px |
| Radio de hoja | 34 px |
| Píldoras | 999 px |

Si un valor no está en esta tabla, se propone como token: no se inventa.

## Color y materiales
- [ ] Solo `--canvas`, `--surface`, `--s2`, `--s3`, `--text`, `--muted`, `--dim`, `--accent`, `--pos`, `--neg`, `--warn`, `--info` (y sus versiones `-s`), y `--c1..c6` en gráficos.
- [ ] Ningún estado que se comunique solo con color.
- [ ] El vidrio (`--glass`) solo en la barra o la navegación.

## Estados
- [ ] Hover y foco visible, en escritorio.
- [ ] Presionado (`scale(.97)`), seleccionado (`.on`) y deshabilitado.
- [ ] Carga: un esqueleto con la forma final.
- [ ] Vacío: qué falta y cuál es la próxima acción.
- [ ] Error: qué pasó y qué hacer.

## Anchos y temas
- [ ] 320, 390 y 1280 px (columnas de escritorio).
- [ ] Claro y oscuro.
- [ ] Fuente del sistema al 130 %.
