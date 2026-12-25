---
name: cartera-anti-slop
description: Detecta y corrige patrones visuales y de lenguaje típicos de IA genérica en pantallas, componentes, textos, mockups o diffs de CARTERA+ (separadores, emojis, píldoras de más, tarjetas anidadas, gradientes, texto de relleno). Usala antes de pedir aprobación de cualquier cambio visible o de texto.
---

# CARTERA+ · Anti-AI-slop

## Propósito

Que todo lo que la persona ve parezca hecho por personas atentas: cada elemento cumple una función y no hay decoración de plantilla.

## Cuándo usarla

- Antes de pedir aprobación de cualquier cambio de interfaz o de texto.
- Al revisar un mockup, una pantalla portada o un texto de la IA.
- Al refinar los mockups aprobados (`E2-02`).

## Entradas necesarias

Alguna de estas: un diff (`git diff`), los archivos tocados, las capturas o los artboards del lienzo.

## Estándares de referencia

- `.claude/rules/diseno-y-anti-slop.md`, sección «Anti-slop».
- `.claude/rules/escritura-ux.md`.
- `catalogo.md`, en esta carpeta: los patrones con ejemplos de antes y después, y los comandos de búsqueda.

## Principios

- Un elemento sin función se quita.
- La jerarquía se logra con tipografía y espacio, no con contenedores, píldoras ni color.
- El texto lo escribe una persona que conoce a quien lo lee.

## Flujo de trabajo

1. **Correr las búsquedas de `catalogo.md`** sobre los archivos tocados.
2. **Revisar las capturas** contra la lista visual del catálogo.
3. **Clasificar cada hallazgo:**
   - **nuevo:** lo introdujo el cambio y bloquea;
   - **heredado del mockup:** se refina en el lienzo por `E2-02`;
   - **legítimo:** notación financiera o puntuación real.
4. **Proponer la corrección mínima** por hallazgo.
5. **Pedir la revisión del agente `revisor-anti-slop`.**

## Patrones prohibidos

La lista completa está en la regla. Los más frecuentes son:
- separadores «·» en cadena y rayas largas decorativas;
- emojis;
- frases motivacionales;
- píldoras de más y grillas de KPI repetidas;
- tarjetas anidadas;
- gradientes;
- cejas en mayúsculas innecesarias;
- texto explicativo de más.

## Criterios de aceptación

- Cero hallazgos **nuevos**.
- Los heredados, anotados para `E2-02`.

## Validación requerida

Las búsquedas de `catalogo.md`, una mirada a las capturas y el agente `revisor-anti-slop`.

## Ejemplo

> **Diff:** `<span>Activo · cada mes · fijo</span>`.
>
> **Hallazgo:** nuevo; son tres datos encadenados con «·».
>
> **Corrección:** «Cada mes, fijo» como subtítulo, y «Activo» como estado visible solo si cambia algo.

## Entregable

Una tabla con dónde está cada hallazgo, el patrón, la clase (nuevo, heredado o legítimo) y la corrección. Si no hay hallazgos, una línea que lo diga.
