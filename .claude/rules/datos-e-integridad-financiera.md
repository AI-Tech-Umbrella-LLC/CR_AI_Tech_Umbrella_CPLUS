# Carga de datos sin fricción e integridad financiera

## Carga de datos (web y móvil)

Toda carga necesaria tiene que ser cómoda en web y en móvil. Se usa:

- **Montos:** formato por moneda (`parseMonto`, `MoneyField`, moneda nativa de la entidad) y el teclado correcto en el móvil (`inputMode`).
- **Valores:** sugerencias, valores recientes y valores por defecto visibles y editables. Autocompletado y plantillas reutilizables. No pedir lo que el sistema ya sabe.
- **Errores:** validación en línea, borradores que se conservan, deshacer donde corresponda y recuperación de errores.
- **Uso:** teclado completo, divulgación progresiva y carga por lotes donde sirva.
- **Locale:** monedas, separador decimal, fechas y zona horaria del perfil (`fecha-natural.ts` con la zona del perfil, `src/components/tz`).

## Integridad (no negociable)

- **Nunca se cambia un valor financiero sin avisar.** Una fecha que no se entiende se informa; no se reemplaza por hoy.
- **Una sola acción, un solo efecto:**
  - doble envío bloqueado (`pending`, `startTransition`);
  - guarda de duplicados antes de escribir;
  - confirmación o deshacer en lo que mueve dinero.
- **Las acciones del Asesor nunca se ejecutan solas:** se proponen en una tarjeta editable.
- **Saldos reales, pronósticos y estimados se distinguen** en texto, no solo con color.
- **Ningún estado financiero se comunica solo con color.** Va con texto o con ícono.
- **La exactitud está por encima de la estética.** Si un diseño no alcanza para mostrar la cifra completa, cambia el diseño, no la cifra.
- **Dinero:** un evento de dinero es un solo hecho (transacción vinculada con su registro), con el orquestador. La interfaz no escribe en dos lugares por su cuenta.
- **Multimoneda:** cada entidad en su moneda nativa. Las conversiones, solo en los servicios que ya las hacen.
- **Permisos:** las puertas de plan (`can()`, `exigirCrecimiento`, `crecimiento-puertas`) se respetan en el servidor y en la interfaz. Una pantalla nueva que nombra una acción de Crecimiento va en `PERMITIDOS` con su motivo.

## Verificación financiera en cada gate

- Pruebas del motor tocado, si se tocó alguno, cosa que no debería pasar en una tarea de interfaz.
- Una prueba de cableado que confirme que la hoja llama a la acción de siempre con el monto en la moneda correcta.
- Una cifra de prueba con nueve dígitos y una con decimales.
