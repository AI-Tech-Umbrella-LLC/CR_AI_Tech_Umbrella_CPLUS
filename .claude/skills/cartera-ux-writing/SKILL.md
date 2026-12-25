---
name: cartera-ux-writing
description: Escribe o revisa el texto de interfaz de CARTERA+ (botones, títulos, errores, vacíos, avisos, celebraciones, tooltips, mensajes del Asesor) con voseo costarricense, tono de criterio y precisión financiera. Usala en cualquier texto que la persona vaya a leer.
---

# CARTERA+ · Escritura de interfaz

## Propósito

Que cada texto sea breve, preciso y escrito para esta persona: con voseo, con criterio y sin relleno.

## Cuándo usarla

- Cualquier texto visible nuevo o cambiado: botones, títulos, etiquetas, errores, estados vacíos, avisos, push, correos, tooltips y celebraciones.
- Los textos que genera o propone el Asesor. Los cambios en `src/lib/ai/**` necesitan que Memo esté al tanto.

## Entradas necesarias

1. Dónde aparece el texto y qué decisión acompaña.
2. Qué sabe y qué no sabe la persona en ese momento.
3. Los datos que muestra, si los hay.

## Estándares de referencia

- `.claude/rules/escritura-ux.md`.
- `docs/experience-2.0/09-escritura-ux.md`, con ejemplos.
- `glosario.md`, en esta carpeta: los términos de la casa y la tabla de voseo.
- El territorio de marca: la carencia es de criterio, no de carácter.

## Principios

- Claridad antes que ingenio.
- Verbo y objeto en las acciones.
- El error dice qué pasó y qué hacer.
- La proyección se dice proyección.
- Ninguna palabra sobra.

## Flujo de trabajo

1. **Escribir la función del texto** en una línea: informar, pedir, confirmar o celebrar.
2. **Redactar con voseo y con los términos del `glosario.md`.**
3. **Recortar:** quitar adjetivos, repeticiones con el título y explicaciones obvias, que van a un «?».
4. **Revisar la precisión:** real, estimado o proyectado; «integraciones disponibles», no «conectar bancos».
5. **Revisar el ancho:** cabe sin cortarse en 320 px y con texto al 130 %.
6. **Correr las búsquedas** de la skill `cartera-anti-slop` sobre el texto.

## Patrones prohibidos

- «Tú» o ustedeo.
- Signos de exclamación de festejo y emojis.
- Lenguaje de marketing dentro de la app.
- Culpar a la persona («ingresaste mal»).
- Jerga técnica («error 500», «sincronización fallida»).
- Datos reales en ejemplos, pruebas o commits (el repo es público).

## Criterios de aceptación

- Solo voseo.
- Las acciones llevan verbo y objeto.
- Los errores dicen qué hacer.
- Ningún texto cortado.
- Revisión anti-slop sin hallazgos.

## Validación requerida

- La guarda de voseo (B-08, cuando exista).
- La skill `cartera-anti-slop`.
- La revisión de Memo para el texto de marca.

## Ejemplo

| Caso | Antes | Después |
|---|---|---|
| Vacío | «No tienes metas aún» | «Todavía no tenés metas. Creá una y te decimos cuándo llegás.» |
| Error | «Error al guardar» | «No pudimos guardar la meta. Revisá la conexión y probá de nuevo.» |

## Entregable

Una tabla de textos con la ubicación, el texto final y la nota de la función de cada uno.
