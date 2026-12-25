# Matriz de verificación por plataforma

| Verificación | Web de escritorio (1280/1440) | iOS (390, WebView) | Android (390, WebView) |
|---|---|---|---|
| El camino existe y se encuentra | Barra lateral, pestañas, ⌘K | Barra inferior, pestañas, «+» | Igual que iOS |
| Entrada | Puntero, hover y teclado (Tab, Enter, Escape) | Toque, deslizar | Toque, deslizar, botón atrás |
| Objetivos | Foco visible | 44 px o más | 48 dp (con 44 px de la casa alcanza) |
| Áreas seguras | — | `env(safe-area-inset-*)` | Barra de navegación del sistema |
| Teclado | Físico | Virtual: el campo no queda tapado | Virtual: `adjustResize` |
| Nativo | Alternativa web (QR para Wallet) | Háptica, Face ID, push, compras, Wallet | Háptica, biometría, push (después de aceptar), compras |
| Texto grande | Zoom del navegador al 200 % | Texto dinámico. Hoy el zoom está bloqueado en `/m`: es una decisión pendiente para M8 | Tamaño de fuente del sistema |
| Datos y preferencias | Mismos datos | Mismos datos | Mismos datos |

## Comandos

```bash
NEXT_PUBLIC_M_SHELL_V2=1 NEXT_PUBLIC_WEB_V2=1 npx next dev -p 3100   # web v2 local
npx playwright test tests/a11y/barra-inferior-movil.spec.ts           # nav-v2 (CI lo corre con banderas)
open -a Simulator                                                     # simulador de iOS (Xcode instalado)
```
