import { mShellV2Enabled } from "@/lib/flags";

import { EsqueletoAnterior } from "../components/esqueleto-anterior";
import { EsqueletoSegunRuta } from "../components/esqueleto-segun-ruta";
import { EsqueletoPantallaV2 } from "../components/v2/esqueleto-pantalla-v2";

/**
 * Esqueleto de las pantallas autenticadas del móvil. Next lo muestra mientras el
 * servidor resuelve la página; sin él, el WebView se queda con la pantalla anterior
 * y en una conexión lenta parece que el toque no registró.
 *
 * Va en (app) y no en m/: /m/login y /m/signup no piden datos, así que un esqueleto
 * ahí sería un parpadeo sin motivo.
 *
 * Es uno solo para todo el grupo a propósito. Con un `loading.tsx` por familia de rutas, Next
 * muestra primero este y después el de la familia: dos esqueletos seguidos. Con el shell v2, cuál
 * corresponde lo dice la ruta de destino (`EsqueletoSegunRuta`): las pantallas v2 no tienen chat,
 * campana ni menú, y las de «Administrar…», Configurar y el cambio de plan sí.
 */
export default function MobileAppLoading() {
  if (!mShellV2Enabled()) return <EsqueletoAnterior />;
  return <EsqueletoSegunRuta v2={<EsqueletoPantallaV2 />} anterior={<EsqueletoAnterior />} />;
}
