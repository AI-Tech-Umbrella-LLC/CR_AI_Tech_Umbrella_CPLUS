# 04 · Matriz de paridad web–móvil

Corte `21a9fb8c`. Desde el 24-dic la web de escritorio renderiza las mismas rutas `/m` en su armazón. Por eso la paridad funcional **es por construcción**, salvo las capacidades de plataforma.

Leyenda: ✔ igual · ◐ igual con otra forma · ✖ no está · L hecho en local, sin subir.

## Funcional

| Función | Web escritorio | iOS | Android | Brecha |
|---|---|---|---|---|
| Las 22 pantallas v2 (lectura) | ✔ | ✔ | ✔ | — |
| Edición en hojas v2 (tandas 1 y 2) | ✔ | ✔ | ✔ | — |
| Altas de entidades (meta, deuda, inversión, póliza, fuente) | ◐ kit anterior | ◐ kit anterior | ◐ kit anterior | E-03 |
| Reglas, cuentas, plantillas, importar CSV | ◐ kit anterior | ◐ | ◐ | E-03 |
| Monitor de fondos | L | L | L | Subir (B-01) |
| Adelantar cuotas | L | L | L | Subir (B-01) |
| Moneda de visualización | L | L | L | Subir (B-01) |
| Fusionar categorías | ✔ («Eliminar sobre · Reasignar a») | ✔ | ✔ | — |
| Registrar con teclado | ✔ | ✔ | ✔ | — |
| Asesor y escaneo de recibos | ✔ (archivo) | ✔ (cámara) | ✔ (cámara) | — |
| Ingesta por correo | ✔ | ✔ | ✔ | — |
| Registrar solas las compras del correo del banco (interruptor en Configuración o Perfil) | ✔ | ✔ | ✔ | — |
| Entraron solos y «Deshacer» (Transacciones) | ✔ | ✔ | ✔ | — |
| Aviso de que el correo de un banco puede no estar llegando (Transacciones) | ✔ | ✔ | ✔ | — |
| Último aviso de cada banco (Configuración o Perfil) | ✔ | ✔ | ✔ | — |
| Atajo de Apple Wallet | ◐ (QR para el iPhone) | ✔ | ✖ (no aplica) | — |
| Pagos por notificación: leer las notificaciones de las apps elegidas (apagado, `NEXT_PUBLIC_ANDROID_AVISOS`) | ✖ (no aplica) | ✖ (iOS no lo permite) | ✔ | Excepción de plataforma, W-7. En el iPhone el camino es el atajo |
| Completar un pago de Wallet sin monto | ✔ | ✔ | ✔ | El pago nace en el iPhone; el monto se completa desde cualquier plataforma, en Transacciones |
| Ver cómo llegó un movimiento y decidir si el aviso del banco y el pago de Apple Pay son el mismo | ✔ | ✔ | ✔ | La pregunta está en Transacciones, «Por revisar». En `/m` v2 se llega con «Por revisar · N», que abre la bandeja anterior (E-03) |
| Biometría y bloqueo de la app | ✖ (no aplica) | ✔ | ✔ | — |
| Push | ✖ | ✔ | ✔ | [S] Avisos web: fuera de alcance |
| Compra y cambio de plan | Stripe (`/suscripcion`, `/empezar`) | App Store (RevenueCat) | Play (RevenueCat, en borrador) | Paywall con mockup nuevo |
| Restaurar compras | — | ✔ | ✔ | — |
| ⌘K, buscar o ir a… | ✔ | ✖ | ✖ | [S] En el móvil lo cubren la barra y el buscador de Transacciones |
| Configurar, perfil, plan, alta, restablecer | ◐ kit anterior | ◐ | ◐ | E-04 |

## Visual

| Superficie | Web escritorio | Móvil | Brecha |
|---|---|---|---|
| Pantallas v2 | Columnas (`escritorio-v2.css`) | 390 px, idénticas al mockup | REFINE: tooltip y hover propios de escritorio en los gráficos |
| Kit anterior | Columna de 820 px centrada | Ancho completo | ELEVATE (E-03) |
| Carga | Esqueleto del kit anterior | Esqueleto del kit anterior | E-06 |
| Acceso | `/m/login` v2 a dos columnas | `/m/login` v2 | — |
| Marketing | Landing v3 | — (la app abre en el acceso) | — |

## Cobertura de pruebas por superficie

| Superficie | Unitarias | E2E | axe | Capturas y diff |
|---|---|---|---|---|
| v2 móvil (`M_SHELL_V2`) | ✔ (guardas por componente) | ✔ `nav-v2` | ◐ solo specs de `nav-v2` | ✖ (E-01) |
| v2 escritorio (`WEB_V2`) | ✔ (`escritorio-v2.test.ts`) | ✖ | ✖ | ✖ (E-01) |
| Kit anterior | ✔ | ✔ smoke | ✔ 2 shards | ✔ 4 shards |

**Conclusión:** la paridad funcional está prácticamente cerrada: faltan 3 subidas. La deuda real está en la paridad **visual** y en la **red de pruebas de lo que hoy ven las personas**.
