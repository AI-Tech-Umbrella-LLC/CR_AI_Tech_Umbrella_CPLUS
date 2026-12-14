# Alertas de inversión — cadencias

Las alertas (`/api/investments/price-alerts`) se barren en **dos cadencias separadas** por tipo,
para que la alerta de **precio** se revise seguido sin gastar de más en los proveedores de precios:

| Tipo | Query | Cadencia | Quién la dispara |
|---|---|---|---|
| **Precio** | `?kinds=price` | cada 15 min (`*/15`) | **Cron de Vercel** (`vercel.json`) |
| **Fecha** (años invertido, vesting) | `?kinds=date` | 1×/día | **Cron de Vercel** (`vercel.json`) |

Solo la corrida de **precio** consulta proveedores de mercado; la de **fecha** es puro comparado de
fechas. En la de precio:

- **Cripto:** velas de 1 minuto de Binance (`binanceVelas1m`, host `data-api.binance.vision`) de los
  últimos 20 min (`VENTANA_MS`: 15 de cadencia + 5 de margen por el jitter de Vercel Cron). El precio
  actual es el cierre de la última vela, y el máximo/mínimo de la ventana dispara también un
  **toque** que se devolvió entre dos corridas. La ventana de cada alerta arranca en su `updated_at`:
  editarla o reactivarla la reinicia, así un pico anterior a la edición no la dispara. Si Binance no
  trae velas (451, par inexistente, timeout), cae a `getMarketPrice` con precio puntual.
- **Acciones y ETF:** `getMarketPrice`, precio puntual de cada corrida (sin detección de toques). Sin query (`?kinds=all`) evalúa todo — retrocompatible.

## Disparo manual

`.github/workflows/price-alerts.yml` quedó **solo con disparo manual** (Actions → price-alerts-sweep
→ Run workflow). Usa el secret `CRON_SECRET` (el **mismo valor** que el env `CRON_SECRET` de Vercel) y
la variable `ALERTS_CRON_URL` (la URL de producción del endpoint, **sin** query). Manda
`Authorization: Bearer $CRON_SECRET` a `${ALERTS_CRON_URL}?kinds=price` y falla si el HTTP no es 2xx.

## Caveats honestos

- **No es tiempo real.** La alerta es tan frecuente como el barrido: cada 15 min en precio y una vez
  al día en fecha. Vercel Cron es *best effort*: no reintenta si una corrida falla.
- **Toques solo en cripto.** Acciones y ETF usan el precio del momento de cada corrida: un pico que se
  devuelve dentro de los 15 min no se ve. Detectarlo pide velas intradía de un proveedor pago.
- **Sin push.** El aviso llega por correo y por la campana in-app; todavía no hay notificación push.
- **Proveedores:** el barrido de cripto ya no gasta créditos de CoinGecko (solo de respaldo); Binance
  pesa 2 por llamada de velas, muy por debajo de su límite por IP. Acciones/ETF siguen pasando por
  `getMarketPrice` 1× por símbolo (por eso el dedupe): Finnhub (60/min) aguanta; ojo con el
  **fallback AlphaVantage (25/DÍA)** si Finnhub falla seguido.
- **Historia:** hasta diciembre de 2026 el barrido de precio corría en GitHub Actions «cada 5 min»,
  porque Vercel Hobby no permitía crons sub-diarios. En la práctica, GitHub corría 2 o 3 por día.
  Con Vercel Pro se movió a `vercel.json` (cada hora) y en diciembre de 2026 pasó a cada 15 min con
  la detección de toques en cripto.
