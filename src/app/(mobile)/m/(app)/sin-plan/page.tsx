import { MobileHeader } from "../../components/mobile-header";
import { MEmptyState } from "../../components/content-kit";
import { CerrarSesionForm } from "../../components/cerrar-sesion-form";
import { VerPlanesNavegador } from "../../components/ver-planes-navegador";
import { quienPaga } from "../../lib/quien-paga";
import { getUser } from "@/lib/auth/session";
import { altasAbiertas } from "@/lib/flags";
import { yaPidioLaApertura } from "@/lib/planes/aviso-apertura";
import { PrimeraVezV2 } from "../../components/v2/primera-vez-v2";
import { nombreDePilaDeLaCuenta } from "../../lib/inicial-v2";
import { Paywall } from "./paywall";

/**
 * /m/sin-plan — la cuenta existe pero no tiene plan activo.
 *
 * Dice el ESTADO y ofrece las salidas reales: ir a Ajustes (descargar los datos, borrar la
 * cuenta) o cerrar sesión, y suscribirse: en la app con el paywall de la tienda, en un navegador
 * con «Ver planes» hacia /suscripcion.
 *
 * El paywall nativo vive en `paywall.tsx` y solo se renderiza dentro de Capacitor: compra en
 * App Store / Google Play con los precios que da la tienda. En el navegador no pinta nada.
 *
 * «Ver planes» es al revés: `VerPlanesNavegador` solo lo pinta en un navegador, y solo si
 * `quienPaga()` da `web` (con una suscripción de tienda activa, o si no se pudo saber, no sale).
 *
 * Lo que NO hace, y no es un olvido: ni el HTML del servidor ni la app llevan ese enlace,
 * mencionan Stripe o sugieren «entrá por la web». Dirigir a comprar fuera de la tienda viola
 * Apple 3.1.1 y las Google Payments Policies, y eso incluye el rodeo de mandar al navegador.
 *
 * No hace falta lógica para salir de esta pantalla: cuando el plan vuelva a estar
 * activo, la guarda del layout deja de redirigir y la app se abre sola.
 */
export const dynamic = "force-dynamic"; // depende de la sesión

export default async function MobileSinPlan() {
  // Con las suscripciones cerradas no se ofrece ningún plan (ver `altasAbiertas`).
  if (!altasAbiertas()) {
    const user = await getUser();
    const [nombre, yaPedido] = await Promise.all([
      nombreDePilaDeLaCuenta(),
      user ? yaPidioLaApertura(user.id) : false,
    ]);
    return <PrimeraVezV2 nombre={nombre} yaPedido={yaPedido} />;
  }
  const [user, paga] = await Promise.all([getUser(), quienPaga()]);
  return (
    <div className="m-scroll" data-sin-plan>
      <div className="m-pad">
        {/* Sin acciones: el muro devuelve acá al Asesor, a la campana y a todo el menú. */}
        <MobileHeader variant="inner" title="Tu cuenta" acciones={false} />
        <MEmptyState
          icon="protection"
          title="Tu cuenta no tiene un plan activo"
          description="Podés seguir accediendo a tus datos, descargarlos o borrar tu cuenta desde Ajustes."
          actionLabel="Ir a Ajustes"
          actionHref="/m/perfil"
        />
        {paga?.tipo === "web" ? <VerPlanesNavegador /> : null}
        {user ? <Paywall userId={user.id} /> : null}
        <CerrarSesionForm style={{ marginTop: 12 }}>
          <button className="m-btn m-btn-block m-btn-secondary" type="submit">
            Cerrar sesión
          </button>
        </CerrarSesionForm>
      </div>
    </div>
  );
}
