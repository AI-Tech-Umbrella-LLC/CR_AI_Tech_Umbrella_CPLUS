# 04 · Matriz de paridad web–móvil

Corte `7af3cf9b` (27-dic-2026, M6 · paso 16; la versión anterior era del corte `21a9fb8c`). Desde el 24-dic la web de escritorio renderiza las mismas rutas `/m` en su armazón. Por eso la paridad funcional **es por construcción**, salvo las capacidades de plataforma. El análisis de navegación está en el doc 22.

Leyenda: ✔ igual · ◐ igual con otra forma · ✖ no está.

## Funcional

| Función                                                           | Web escritorio                      | Web móvil            | iOS                                 | Android           | Brecha                                                       |
| ----------------------------------------------------------------- | ----------------------------------- | -------------------- | ----------------------------------- | ----------------- | ------------------------------------------------------------ |
| Las 22 pantallas v2 (lectura)                                     | ✔                                   | ✔                    | ✔                                   | ✔                 | —                                                            |
| Edición rápida en hojas v2                                        | ✔                                   | ✔                    | ✔                                   | ✔                 | —                                                            |
| Altas y edición completa (meta, deuda, inversión, póliza, fuente) | ◐ «Administrar» (kit anterior)      | ◐                    | ◐                                   | ◐                 | E-03: se portan en M6                                        |
| Reglas, cuentas, plantillas, importar CSV                         | ◐ «Administrar»                     | ◐                    | ◐                                   | ◐                 | E-03                                                         |
| Comparar el archivo del banco y agregar solo lo que falta (W-10)  | ✔                                   | ✔                    | ✔                                   | ✔                 | La web además deja elegir la cuenta, como antes              |
| Monitor de fondos y adelantar cuotas                              | ◐ «Administrar inversiones»         | ◐                    | ◐                                   | ◐                 | Subidos; viven en el kit anterior                            |
| Moneda de visualización                                           | ✔                                   | ✔                    | ✔                                   | ✔                 | —                                                            |
| Registrar con teclado (+)                                         | ✔                                   | ✔                    | ✔                                   | ✔                 | —                                                            |
| Constancia: días seguidos y el mes en puntos (Hoy)                | ✔                                   | ✔                    | ✔                                   | ✔                 | Apagada (`NEXT_PUBLIC_CONSTANCIA`). `/dashboard` no la muestra |
| Cápsulas «¿Por qué…?» en nueve pantallas (H-09)                   | ✔                                   | ✔                    | ✔                                   | ✔                 | Apagadas (`NEXT_PUBLIC_CAPSULAS`). Solo en `/m` v2           |
| «Tu ruta»: etapa, qué falta y una acción (Hoy · Progreso, H-11)   | ✔                                   | ✔                    | ✔                                   | ✔                 | Apagada (`NEXT_PUBLIC_RUTA`). Solo en `/m` v2                |
| Fondos y acciones, cada monto en su moneda                        | ✔                                   | ✔                    | ✔                                   | ✔                 | —                                                            |
| Configurar: guardar el aporte de un fondo o una meta              | ✔                                   | ✔                    | ✔                                   | ✔                 | La explicación de la moneda va bajo el campo, no en un «?»   |
| Valor, precio e invertido de cada posición, en su moneda          | ✔                                   | ✔                    | ✔                                   | ✔                 | En «Administrar». La tabla de `/patrimonio` web no convierte |
| Hoja de una inversión: aportes, pagos, renta y alertas            | ✔                                   | ✔                    | ✔                                   | ✔                 | La web clásica conserva el gráfico de toda la cartera        |
| Vender, retirar y dar de alta una inversión, con sus reglas       | ✔                                   | ✔                    | ✔                                   | ✔                 | El servidor las exige en las dos                             |
| Montos, porcentajes y cantidades con tres decimales               | ✔                                   | ✔                    | ✔                                   | ✔                 | La web clásica usa otro campo, que no tenía el error         |
| Historial por mes que lee el Asesor: una falla no lo pisa         | ✔                                   | ✔                    | ✔                                   | ✔                 | —                                                            |
| Asesor y escaneo de recibos                                       | ✔ (archivo)                         | ✔ (archivo o cámara) | ✔ (cámara)                          | ✔ (cámara)        | H-8 (doc 22): el escaneo no chequea el plan                  |
| Permitir la IA de Google o retirar el permiso (IA-1)              | ✔                                   | ✔                    | ✔                                   | ✔                 | —                                                            |
| El precio dice su hora si no es reciente (R-2)                    | ✔                                   | ✔                    | ✔                                   | ✔                 | El selector de moneda no la dice con un bitcoin viejo        |
| Alertas de precio, en la moneda de la inversión                   | ✔                                   | ✔                    | ✔                                   | ✔                 | Se crean desde el detalle de la inversión                    |
| Ingesta por correo, «Entraron solos» y «Deshacer»                 | ✔                                   | ✔                    | ✔                                   | ✔                 | —                                                            |
| Correo de un banco callado y último aviso por banco               | ✔                                   | ✔                    | ✔                                   | ✔                 | —                                                            |
| «¿Es el mismo pago?» (Apple Pay contra el aviso del banco)        | ✔                                   | ✔                    | ✔                                   | ✔                 | En `/m` v2, en la hoja del pago; en la web, en Transacciones |
| Ver un pago que espera y guardarlo con su sobre (W-9)             | ✔                                   | ✔                    | ✔                                   | ✔                 | En `/m` v2, Hoy y Transacciones; en la web, desde el panel   |
| Atajo de Apple Wallet                                             | ◐ (QR para el iPhone)               | ◐                    | ✔                                   | ✖ (no aplica)     | —                                                            |
| Atajo de notificaciones, iOS 27 o más (W-8)                       | ◐ (QR para el iPhone)               | ◐                    | ✔                                   | ✖ (correos)       | Con `NEXT_PUBLIC_WALLET_SHORTCUT_27_URL`, todavía sin poner  |
| Completar un pago de Wallet sin monto                             | ✔                                   | ✔                    | ✔                                   | ✔                 | —                                                            |
| Vibración en los tres momentos (doc 21)                           | ✖ (no aplica)                       | ✖                    | ✔                                   | ✔                 | —                                                            |
| Reducir movimiento y transparencia (ajuste de la app)             | ✔                                   | ✔                    | ✔ (y el del sistema, por el puente) | ✔                 | —                                                            |
| Biometría y bloqueo de la app                                     | ✖ (no aplica)                       | ✖                    | ✔                                   | ✔                 | —                                                            |
| Push                                                              | ✖                                   | ✖                    | ✔                                   | ✔                 | [S] Avisos web: fuera de alcance                             |
| Aviso de un gasto del correo del banco (bandera de push apagada)  | ◐ (se configura)                    | ◐ (se configura)     | ✔                                   | ✔                 | Avisos web: fuera de alcance                                 |
| Compra y cambio de plan                                           | Stripe (`/suscripcion`, `/empezar`) | Stripe               | App Store (RevenueCat)              | Play (RevenueCat) | —                                                            |
| Aviso de que se cobran dos suscripciones, y dónde se cancelan     | ✔ (`/suscripcion`, Cuenta)          | ✔ (`/suscripcion`)   | ✖                                   | ✖                 | Apple 3.1.1: la app no nombra otro lugar donde se paga       |
| Restaurar compras                                                 | —                                   | —                    | ✔                                   | ✔                 | —                                                            |
| Buscar o ir a… (⌘K)                                               | ✖ (perdido con el armazón v2)       | ✖                    | ✖                                   | ✖                 | **H-1 y H-2 (doc 22):** PR 1 de la propuesta                 |
| Insignias de los núcleos (acciones, por revisar, metas en riesgo) | ✖                                   | ✖                    | ✖                                   | ✖                 | **H-3:** PR 2                                                |
| Volver al origen y el filtro de Transacciones al volver           | ✖                                   | ✖                    | ✖                                   | ✖                 | **H-4 y H-5:** PR 3                                          |
| Atajos de teclado                                                 | ✖ (solo Escape y flechas en menús)  | —                    | —                                   | —                 | **H-6:** PR 4                                                |
| Configurar, perfil financiero, plan, alta, restablecer            | ◐ mockup nuevo pendiente            | ◐                    | ◐                                   | ◐                 | E-04                                                         |

## Visual

| Superficie                   | Web escritorio (≥ 900 px)                      | Tableta (600–899 px)                                           | Teléfono                   | Brecha                            |
| ---------------------------- | ---------------------------------------------- | -------------------------------------------------------------- | -------------------------- | --------------------------------- |
| Pantallas v2                 | Barra lateral y columnas (`escritorio-v2.css`) | El diseño del teléfono a todo el ancho                         | 390 px, como el mockup     | H-7: tableta (PR 4: ancho máximo) |
| Kit anterior («Administrar») | Columna de 820 px centrada                     | Ancho completo                                                 | Ancho completo             | ELEVATE (E-03)                    |
| Acceso                       | `/m/login` v2 a dos columnas                   | `/m/login` v2                                                  | `/m/login` v2              | —                                 |
| App nativa                   | —                                              | iPad: la app de iPhone ampliada (`TARGETED_DEVICE_FAMILY = 1`) | iPhone y Android, vertical | Decisión 4 del doc 22             |

## Cobertura de pruebas por superficie

| Superficie                       | Unitarias                   | E2E        | axe                            | Capturas y diff                                                    |
| -------------------------------- | --------------------------- | ---------- | ------------------------------ | ------------------------------------------------------------------ |
| v2 (`M_SHELL_V2`, `DIRECCION_C`) | ✔                           | ✔ `nav-v2` | ✔ vitrinas y specs de `nav-v2` | ✔ diff visual con las banderas de producción, a 390, 768 y 1280 px |
| v2 escritorio (`WEB_V2`)         | ✔ (`escritorio-v2.test.ts`) | ◐          | ◐                              | ◐ (la bandera no está en el juego de producción de QA)             |
| Kit anterior                     | ✔                           | ✔ smoke    | ✔ 2 shards                     | ✔                                                                  |

**Conclusión:** la paridad funcional entre superficies está cerrada. Lo que falta es igual en todas: buscar o ir a, insignias, volver con contexto y atajos (doc 22), más las altas en la interfaz nueva (E-03).
