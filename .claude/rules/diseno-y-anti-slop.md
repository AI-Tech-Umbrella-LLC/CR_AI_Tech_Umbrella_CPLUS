---
paths:
  - "src/app/**"
  - "src/components/**"
  - "src/styles/**"
  - "src/modules/**/components/**"
  - "docs/cartera-plus-redesign/mockups/**"
---

# Diseño: «lujo silencioso inteligente» y anti-slop

Referencias de calidad, nunca de identidad:
- Apple para la sofisticación y el detalle.
- Linear para la precisión y la velocidad.
- Things 3 para las interacciones que satisfacen.
- Las mejores apps de finanzas para la claridad.

El lenguaje es propio de CARTERA+. El lujo se comunica con contención, tipografía, espacio, materiales y oficio. Fuera: el cyberpunk, el neón, los efectos tipo Tron y la estética SaaS genérica.

## Sistema de diseño

- **Fuente de verdad visual:** `docs/cartera-plus-redesign/mockups/cartera.css`. Se porta a `src/app/(mobile)/m/mockup-v2.css` con `scripts/design/portar-mockup.mjs` y no se edita a mano. Lo que una pantalla viva necesita va en `mockup-v2-vivo.css`, y lo de escritorio en `escritorio-v2.css`.
- **Sin valores arbitrarios** cuando existe un token: color, tipografía, cifras (Sora, números tabulares), espacio, radio, elevación, transparencia, desenfoque, movimiento, estados y breakpoints. Si falta un token, se propone; no se inventa en línea.
- **Tres copias de tokens hoy** (`tokens.css`, `mobile.css`, `mockup-v2.css`). Consolidarlas es un ítem del roadmap. Mientras tanto, lo nuevo usa los tokens de `mk-`.
- Claro y oscuro siempre. Jerarquía con espacio, no con más contenedores.
- **Marca:** el wordmark CARTERA+ nunca va en itálica y el `+` va en verde `#378451`. El isotipo no va junto al nombre escrito.

## Materiales

- **Web:** materiales inspirados en el vidrio, sin decir que es Liquid Glass nativo, y solo en barra de navegación, barra flotante, barra lateral, popovers, menús contextuales y controles seleccionados.
- **Apps iOS y Android:** son un WebView de `/m`. El material nativo de Apple (Liquid Glass) solo aplica a piezas nativas del shell. Proponerlo es un cambio de `mobile-shell/`, que es zona protegida.
- Nunca vidrio sobre gráficos, formularios, cifras ni contenido denso.
- Respetar `prefers-reduced-transparency` y el contraste.

## Estados de cada control

Hover, foco visible, presionado, seleccionado, cargando, éxito, aviso, error, deshabilitado y vacío. Todos definidos y consistentes con el kit v2 (`HojaV2`, `useAvisoV2`, píldoras `mk-pl`).

## Anti-slop (prohibido cuando no cumple una función)

- Rayas largas decorativas, separadores «·» repetidos y flechas decorativas.
- Emojis en la interfaz funcional, frases motivacionales genéricas y lenguaje de marketing artificial.
- Exceso de píldoras o badges, grillas de tarjetas repetidas, tarjetas dentro de tarjetas, exceso de contenedores redondeados.
- Gradientes arbitrarios, el morado-azul SaaS, brillos decorativos, sombras excesivas.
- Título y subtítulo que dicen lo mismo, etiquetas de sección en mayúsculas innecesarias, patrones repetidos, contenido con cara de relleno, texto explicativo de más, animaciones decorativas.

Se conservan la puntuación legítima, los íconos funcionales y la notación financiera.

**Cómo convive con los mockups aprobados (decisión `E2-02`: refinarlos).** Los mockups usan separadores «·» (71) y cejas en mayúsculas `.ey` (29). Se refinan en este orden:

1. Primero, en el lienzo de mockups.
2. Memo aprueba.
3. Después se porta cada pantalla (la decisión 20 sigue vigente: el código copia el mockup).

Hasta que una pantalla se porte refinada, en producción **se mantiene como está**. En todo lo nuevo se aplica la regla anti-slop completa. Una regla no autoriza, por sí sola, a reescribir una pantalla aprobada sin pasar por el lienzo.

## Texto cortado

Ningún texto puede quedar cortado: ni pestañas, ni títulos, ni cifras, ni filas. Se verifica a 320, 390 y 1280 px, con nombres largos y cifras de nueve dígitos, y con la fuente del sistema al 130 %. El truncado con «…» solo vale en datos de la persona (nombre de un comercio) y siempre con el texto completo accesible.

## Ayuda contextual

- «?» con tooltip, accesible por teclado y por toque. Nada esencial solo en hover.
- Divulgación progresiva y valores por defecto inteligentes.
- No se explica lo obvio. Tooltips, no párrafos (regla del proyecto).
