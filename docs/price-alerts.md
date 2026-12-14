# Alertas de inversión — cadencias

Las alertas (`/api/investments/price-alerts`) se barren en **dos cadencias separadas** por tipo,
para que la alerta de **precio** se revise seguido sin gastar de más en los proveedores de precios:

| Tipo | Query | Cadencia | Quién la dispara |
|---|---|---|---|
| **Precio** | `?kinds=price` | cada hora (minuto 5) | **Cron de Vercel** (`vercel.json`) |
| **Fecha** (años invertido, vesting) | `?kinds=date` | 1×/día | **Cron de Vercel** (`vercel.json`) |

Solo la corrida de **precio** llama a `getMarketPrice`; la de **fecha** es puro comparado de
fechas (no toca proveedores de mercado). Sin query (`?kinds=all`) evalúa todo — retrocompatible.

## Disparo manual

`.github/workflows/price-alerts.yml` quedó **solo con disparo manual** (Actions → price-alerts-sweep
→ Run workflow). Usa el secret `CRON_SECRET` (el **mismo valor** que el env `CRON_SECRET` de Vercel) y
la variable `ALERTS_CRON_URL` (la URL de producción del endpoint, **sin** query). Manda
`Authorization: Bearer $CRON_SECRET` a `${ALERTS_CRON_URL}?kinds=price` y falla si el HTTP no es 2xx.

## Caveats honestos

- **No es tiempo real.** La alerta es tan frecuente como el barrido: a lo sumo cada hora en precio y
  una vez al día en fecha. Vercel Cron es *best effort*: no reintenta si una corrida falla.
- **Rate limits del proveedor (el cuello de botella real):** cada corrida llama `getMarketPrice`
  **1× por símbolo** (por eso el dedupe), y el caché de precio dura 60 s (stock) / 300 s (cripto), así
  que cada barrido le pega a los proveedores en vivo. Finnhub (60/min) y Binance aguantan; ojo con el
  **fallback AlphaVantage (25/DÍA)** y con Yahoo/CoinGecko (límite por IP). Por eso arranca **cada
  hora** y no cada 5 min (288 corridas/día agotarían el free tier). Si el presupuesto de proveedores
  aguanta, se puede bajar a 15 min.
- **Historia:** hasta diciembre de 2026 el barrido de precio corría en GitHub Actions «cada 5 min»,
  porque Vercel Hobby no permitía crons sub-diarios. En la práctica, GitHub corría 2 o 3 por día.
  Con Vercel Pro se movió a `vercel.json`.
