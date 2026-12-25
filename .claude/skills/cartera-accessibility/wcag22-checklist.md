# WCAG 2.2 AA: los criterios que más pesan en CARTERA+

| Criterio | Qué pide | En CARTERA+ |
|---|---|---|
| 1.1.1 Contenido no textual | Alternativa de texto | Gráficos con resumen accesible (`src/components/charts/core/accesible.ts`); íconos con nombre |
| 1.3.1 Información y relaciones | Semántica | `label` en los campos, `<main>` y encabezados en orden |
| 1.4.1 Uso del color | No solo con color | Los veredictos financieros llevan texto e ícono |
| 1.4.3 Contraste (mínimo) | 4,5:1 / 3:1 | Tokens medidos; los nuevos se miden |
| 1.4.4 Cambio de tamaño del texto | 200 % sin pérdida | ⚠️ Zoom bloqueado en `/m` (decisión pendiente para M8) |
| 1.4.10 Reflujo | 320 px sin scroll horizontal | Capturas a 320 px |
| 1.4.11 Contraste no textual | 3:1 en controles y gráficos | Bordes de campos, interruptores, series de gráficos |
| 1.4.13 Contenido al pasar el puntero | Tooltips que se pueden cerrar y que se mantienen | `tooltip-layer`, `help-tip` |
| 2.1.1 Teclado | Todo con teclado | Hojas, pestañas, gráficos |
| 2.4.3 Orden del foco | Lógico | Hojas que atrapan el foco y lo devuelven al cerrar |
| 2.4.7 Foco visible | Visible | Anillo de foco en `mk-` |
| 2.4.11 Foco no tapado (mínimo) | El foco no queda oculto | Barra inferior, «+» y aviso del ritmo |
| 2.5.7 Movimientos de arrastre | Alternativa a arrastrar | Ritmo y gráficos explorables: también con toque o teclado |
| 2.5.8 Tamaño del objetivo (mínimo) | 24 px o más | La casa usa 44 px |
| 3.3.1 Identificación de errores | El error se describe en texto | `aria-describedby` |
| 3.3.7 Entrada redundante | No volver a pedir lo ya ingresado | Valores precargados (skill `cartera-data-entry`) |
| 3.3.8 Autenticación accesible | Sin pruebas cognitivas | Google, Apple, enlace por correo y Face ID |
| 4.1.2 Nombre, función y valor | ARIA correcto | `aria-pressed` en las píldoras, `aria-expanded` en las hojas |

## Etiquetas de axe

```ts
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
```

Hoy los specs usan las cuatro primeras: sumar `wcag22aa` es parte de B-02.
