# Catálogo anti-slop

## Búsquedas

Cambiar `<archivos>` por los archivos del diff.

```bash
grep -n "·" <archivos>                        # separadores en cadena: revisar si hay 2 o más por línea
grep -nE "—|–" <archivos>                     # rayas largas en texto visible (las de los comentarios no cuentan)
grep -nP "[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}]" <archivos>   # emojis
grep -nE "→|⟶|➜|»" <archivos>                 # flechas decorativas
grep -nE "¡[^!]*!|increíble|genial|seguí así|vas súper" -i <archivos>  # tono motivacional
grep -nE "\b(Tienes|Puedes|Eres|Quieres|Cuéntanos|Crea tu)\b" <archivos>  # «tú» en lugar de voseo
grep -nE "text-transform:\s*uppercase|class(Name)?=\"[^\"]*\b(ey|tag)\b" <archivos>  # cejas en mayúsculas
grep -nE "linear-gradient|radial-gradient|box-shadow:.*0 0 [0-9]+px" <archivos>  # gradientes y brillos
```

## Patrones visuales, con su antes y después

| Patrón | Antes | Después |
|---|---|---|
| Ceja que repite el título | «TU AHORRO EN NÚMEROS» sobre «Ahorro» | Solo el título |
| Grilla de KPI repetida | 4 tarjetas iguales en cada pantalla | Una cifra principal y el detalle en la hoja |
| Tarjeta dentro de tarjeta | `card > card` | Filas separadas con `--line` |
| Exceso de píldoras | 3 chips de estado en una fila | Un estado, solo si cambia la decisión |
| Párrafo explicativo | «Sube y baja con los movimientos…» | Un «?» con tooltip |
| Botón genérico | «Guardar» | «Guardar aporte» |
| Celebración vacía | «¡Excelente! 🎉» | «Terminaste de pagar la tarjeta.» |
| Relleno | «Lorem», «Usuario», «$0.00» | `[DATO]` o el dato real |

## Lo que no es slop

- La notación financiera: ₡, $, %, decimales, signo negativo, rangos de fechas.
- Los íconos que cumplen una función: volver, cerrar, el «+», el ojo de los montos.
- La puntuación legítima en texto corrido.
