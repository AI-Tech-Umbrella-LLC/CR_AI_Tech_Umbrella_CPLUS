# 03 · Inventario de funcionalidades

Corte `21a9fb8c`. Columnas: dónde vive cada función, si se ve en v2 y si se edita en v2. Las 3 funciones marcadas «local» están hechas pero no subidas.

| Núcleo · vista | Función | Ruta | Lectura v2 | Edición v2 | Queda en el kit anterior |
|---|---|---|---|---|---|
| Hoy · Panel | Libre para gastar, ritmo del mes, tres cifras, próxima acción | `/m` | ✔ | — | — |
| Hoy · Acciones | Acciones por impacto: hecho, posponer, descartar y su página | `/m/mis-acciones` | ✔ | ✔ | — |
| Hoy · Progreso | Ahorro de 6 meses, cierres, renglones | `/m` (vista) | ✔ | — | — |
| Hoy · arranque | Cuenta sin datos: qué falta configurar | `/m` | ✔ | — | — |
| Flujo · Resumen | Balance a hoy, avances, 6 meses, compromisos | `/m/mi-base-financiera` | ✔ | Liquidez: saldo inicial o ajuste | Conciliación |
| Flujo · Ingresos | Recibido contra esperado, fuentes, estabilidad | `/m/ingresos` | ✔ | Fuente: corregir, anotar lo recibido | Alta y baja de fuentes |
| Flujo · Gastos | Gastado contra presupuesto, mapa de sobres, sobres con alerta | `/m/gastos` | ✔ | — | Altas y bajas de sobres, copiar mes, categorías |
| Flujo · Sobre | Detalle, cómo se llenó, comercios, anomalías | `/m/gastos/sobre/[id]` | ✔ | Ajustar límite, balancear desde otro sobre (con deshacer) | — |
| Flujo · Transacciones | Buscar, filtrar, deslizar | `/m/transacciones` | ✔ | Editar monto, fecha y comercio; sobre; duplicar; borrar | Dividir, confirmar correo, cuentas, reglas, plantillas, importar CSV |
| Flujo · Recurrentes | Comprometido, el mes de un vistazo, lo que falta, cargos que se repiten | `/m/recurrentes` | ✔ | Sumar o quitar (con deshacer) | Plantillas |
| Planes · Metas | Lo ahorrado, anillo por meta, simulador | `/m/metas` | ✔ | Aportar, retirar, corregir | Crear y editar meta |
| Planes · Deudas | Libre de deudas en, cómo baja, cada deuda | `/m/deudas` | ✔ | Anotar un pago | Crear y editar deuda, calculadora, estrategia |
| Planes · Fondos | Meses cubiertos, cada fondo | `/m/fondos` | ✔ | — | Meses de paz, alta de fondo |
| Patrimonio · Resumen | Neto, cómo creció, de qué está hecho | `/m/patrimonio` | ✔ | Valor de un activo | Alta de activos y pasivos |
| Patrimonio · Inversiones | Valor contra aportes, en qué está | `/m/inversiones` | ✔ | Aporte a una posición; monitor de fondos (local) | Alta, venta, dividendos, alertas, valuaciones |
| Patrimonio · Protección | Riesgos cubiertos, pólizas, meses de aguante | `/m/proteccion` | ✔ | Prima de una póliza; pregunta de protección | Alta de póliza |
| Patrimonio · Libertad | Avance, año de llegada, el camino | `/m/libertad` | ✔ | Estilo de vida deseado | — |
| Patrimonio · Indicadores | Dólar, tasas, IPC, qué significa para vos | `/m/indicadores` | ✔ | — (solo lectura) | — |
| Detalle de una posición | Valuación, dividendos, renta, adelantar cuotas (local) | Detalle de una posición en «Administrar inversiones» | — | — | Todo el detalle |
| Asesor | Chat con contexto, tarjetas editables, «Basado en», escaneo de recibos | `/m/asesor` | ✔ | ✔ (tarjeta editable) | — |
| Registrar (+) | Gasto, ingreso o traslado con su teclado | Hoja global | ✔ | ✔ | — |
| Cuenta | Quién es, preferencias, seguridad, cerrar sesión; moneda de visualización (local) | `/m/perfil` | ✔ | Moneda, avisos, exportar, apariencia | Hogar, correo de ingesta, Wallet, bloqueo, memoria, contraseña, borrar cuenta |
| Configurar | Los 4 asistentes (Presupuesto, Control, Defensa, Crecimiento) | `/m/configurar`, `/m/configurar/[wizard]` | Mockup nuevo | Mockup nuevo | Todo |
| Perfil financiero | Asistente de 11 pasos y su lectura | `/m/mi-perfil-financiero`, `/m/perfil-financiero` | Mockup nuevo | Mockup nuevo | Todo |
| Plan | Mi plan, cambio de plan, restaurar compras, código | `/m/perfil/plan`, `/m/sin-plan` | Mockup nuevo | Mockup nuevo | Todo |
| Acceso | Entrar (Apple, Google, correo, Face ID) | `/m/login` | ✔ | — | — |
| Alta y restablecer | Crear cuenta (invitación) y nueva contraseña | `/m/signup`, `/m/reset-password` | Mockup nuevo | Mockup nuevo | Todo |
| Ingesta | Correo IMAP, atajo de Wallet (iOS), «Por revisar» | Servicios, más Cuenta | — | — | Configuración en Cuenta |
| Avisos | Push, recordatorio diario del ritmo, campana | Shell y servicios | Parcial | — | Campana del kit anterior |
| Hogar | Invitaciones, miembros, referidos | Cuenta y `/invitacion/*` | — | — | Todo |
| Suscripción web | `/suscripcion` (interfaz nueva), `/empezar`, Stripe | Web | ✔ (web) | ✔ | — |

## Lo que el mockup muestra y la app no guarda

Estado [V] según `rediseno-ux-blueprint-estado`:

1. La historia de Libertad («Dato real» de años anteriores).
2. Leer pólizas desde una foto.
3. Si la persona cotiza a la seguridad social.

## Capacidades de plataforma

- **iOS:** biometría, Face ID al abrir, push (APNs), hápticos, atajo de Wallet, compras con RevenueCat y Apple Sign-In.
- **Android:** biometría, push (Firebase, solo después de que la persona acepta), hápticos, compras con RevenueCat y Google.
- **Web:** Stripe (checkout y portal), ⌘K, barra lateral.
