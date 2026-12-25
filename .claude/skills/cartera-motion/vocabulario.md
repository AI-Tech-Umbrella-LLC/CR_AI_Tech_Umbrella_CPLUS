# Vocabulario de movimiento

| Pieza | Definición actual | Cuándo |
|---|---|---|
| `rise` | 0,8 s `--ease` | Entrada de bloques al abrir una pantalla. Se mide en M8 por si conviene acortarla |
| `grow` | 0,9 s `--ease` | Barra que se llena (progreso real) |
| `pop` | 0,5 s `--spring` | Confirmación puntual de un valor que cambió |
| `inA` / `inB` | 0,2 s `--ease` | Cambio de vista desde su lado |
| `rvA` / `rvB` | 1 s `--ease` | Trazo de líneas (ritmo del mes) |
| Página `.pg` y app detrás `.app.under` | 0,42 s `--push` | Pantalla que entra y la anterior que se corre (mockup) |
| `@number-flow/react` | — | Cifra principal que cambia de valor |
| `motion` 12 | — | Solo para gestos (arrastrar, deslizar con física) o transiciones de diseño que CSS no resuelve |

## Movimiento reducido (patrón)

```css
@media (prefers-reduced-motion: reduce) {
  .mk-elemento { animation: none; transition: none; }
}
```

En el script:

```ts
const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
```

Si `reducir` es verdadero, se salta directo al estado final.

## Háptica

```ts
import { vibrar } from "@/lib/capacitor/haptica";
// solo después de la respuesta ok del servidor
vibrar("guardado"); // o "toque" para una selección
```
