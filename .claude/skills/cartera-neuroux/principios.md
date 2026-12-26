# Principios NeuroUX: índice rápido

El detalle de cada uno está en las fichas de `docs/experience-2.0/08-marco-neuroux.md`, sección 3: fundamento, evidencia, web, móvil, ejemplo, lo prohibido, la hipótesis y la validación.

| Principio | Evidencia | Uso en CARTERA+ | Antipatrón |
|---|---|---|---|
| Fluidez cognitiva (3.1) | B | Cifra principal con veredicto en palabras; números tabulares; voseo y glosario | Usar la facilidad para que una proyección parezca un hecho |
| Menos carga (3.2) | B | Una pregunta por pantalla y el detalle en la hoja | Esconder lo que hace falta para decidir |
| Reconocer antes que recordar (3.3) | A / D | Sobres y medios probables, destacados y elegidos con un toque | Dejar elegido lo que la persona no eligió |
| Hick (3.4) | B | Una recomendación principal; ⌘K para lo infrecuente | Recortar opciones para empujar una |
| Fitts (3.5) | A | Lo frecuente en la zona del pulgar, 44 px o más; lo destructivo, lejos | Achicar «cancelar» o «bajar de plan» |
| Jakob (3.6) | D | Hoja inferior, deslizar, atrás de Android, Enter y Escape | Imitar a un banco para ganar confianza |
| Gestalt (3.7) | A / B | Un color, un significado; proyección punteada | Mezclar lo pago con lo gratis |
| Progreso hacia la meta (3.8) | B | Anillo, «llegás en…» y la fecha que adelanta un aporte | Progreso regalado o barras por abrir la app |
| Pico-final (3.9) | B | Cada flujo cierra con su resultado y el paso siguiente | Inflar un final malo |
| Autoeficacia (3.10) | B | Vista previa del efecto antes de confirmar | Prometer resultados |
| Autonomía (3.11) | B | «Ahora no» y «No sugerir esto» al mismo nivel; avisos que se apagan | Confirmación con vergüenza, acciones automáticas |
| Respuesta inmediata (3.12) | A / B | Menos de 100 ms visual; vibración con el «ok» | Éxito falso, animaciones que demoran |
| Prevención de errores (3.13) | B | `MoneyField`, guarda de duplicados, deshacer, validación que conserva lo escrito | Fricción para frenar lo que conviene a la persona |
| Divulgación progresiva (3.14) | D / C | Fórmula a un toque («?»), hojas por niveles | Costos o baja dentro de lo «avanzado» |
| Modelos mentales (3.15) | B / C | 5 núcleos, sobres, real, estimado y proyectado; la misma acción en el mismo lugar | «Esto no cuenta para tu presupuesto» |
| Emociones positivas (3.16) | C | Tono sereno; estados negativos con la acción al lado | Miedo, envidia o comparación para vender |

Evidencia: **A** robusta, **B** buena con límites, **C** limitada, **D** heurística de práctica (doc 08, sección 1).

## Plantilla de la nota NeuroUX

```
Objetivo de la persona:
Paso del ciclo (1–7):
Costo base (pasos / decisiones / campos / esperas):
Fricción → principio (nivel de evidencia) → cambio mínimo web / móvil:
Clase (PRESERVE/REFINE/ELEVATE/REBUILD/EXTEND):
Prohibido revisado (ficha + barandas): sí/no, cuál
Hipótesis: si <cambio>, entonces <métrica> <sube/baja>; baranda: <métrica que no debe empeorar>
Validación: revisión experta / prueba moderada (5) + SEQ / E2E / eventos del catálogo
Costo esperado:
```
