# Patrones de cifras CARTERA+

## Notación

| Caso | Cómo se muestra | Nota |
|---|---|---|
| Monto exacto | `formatMoney(v, moneda)`, por ejemplo ₡505.000 | Separador de miles «.» y decimales «,» (es-CR) |
| Cifra corta | ₡1,85 M · ₡920 mil · ₡1.887,65 M | Solo en tarjetas compactas. El valor completo, en el detalle o en el nombre accesible |
| Negativo | −₡642.430 | Signo menos real, no guion. Con texto («operativo») |
| Porcentaje | 5,2 % | Con espacio fino. La cantidad de decimales depende de la decisión |
| Dólares | $2.018 | En su moneda nativa. Se convierte solo en los servicios que ya convierten |
| Estimado | «≈ ₡2,9 M estimado» | Siempre con la palabra |
| Proyección | «llegarías en 2057 con tu aporte actual» | Condicional, nunca como hecho |
| Sin dato | `—` y un texto («sin precio hoy») | Nunca un 0 falso |

## Veredictos (texto y color semántico)

| Estado | Ejemplo | Color |
|---|---|---|
| A favor | «₡38.000 por debajo del ritmo ideal» | `--pos`, con ícono de check |
| Alerta | «Pasado por ₡8.500» | `--neg`, con ícono de alerta |
| Aviso | «Vence en 13 días» | `--warn` |
| Información | «Falta 1 ingreso» | `--info` |

## Casos que siempre se prueban

- 9 dígitos (₡123.456.789).
- Cero.
- Negativo.
- Con decimales.
- Moneda sin tipo de cambio.
- Cuenta sin datos.
