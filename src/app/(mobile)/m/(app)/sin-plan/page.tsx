import { redirect } from "next/navigation";
import { VerPlanesNavegador } from "../../components/ver-planes-navegador";
import { quienPaga } from "../../lib/quien-paga";
import { getUser } from "@/lib/auth/session";
import { altasAbiertas } from "@/lib/flags";
import { yaPidioLaApertura } from "@/lib/planes/aviso-apertura";
import { ElegirPlanV2 } from "../../components/v2/elegir-plan-v2";
import { PrimeraVezV2 } from "../../components/v2/primera-vez-v2";
import { nombreDePilaDeLaCuenta } from "../../lib/inicial-v2";

/**
 * /m/sin-plan — la cuenta existe pero no tiene plan activo. Es la primera pantalla de una cuenta
 * nueva y la que ve quien canceló.
 *
 * Con las suscripciones cerradas (ver `altasAbiertas`) no se ofrece ningún plan: `PrimeraVezV2`.
 * Abiertas, `ElegirPlanV2`: en la app, la compra de App Store / Google Play con los precios que da
 * la tienda; en un navegador, «Ver planes» hacia /suscripcion. En las dos, «Mi cuenta» lleva a
 * descargar los datos, borrar la cuenta o cerrar sesión.
 *
 * `VerPlanesNavegador` solo se pinta en un navegador, y solo si `quienPaga()` da `web` (con una
 * suscripción de tienda activa, o si no se pudo saber, no sale).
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
  const user = await getUser();
  if (!user) redirect("/m/login");
  if (!altasAbiertas()) {
    const [nombre, yaPedido] = await Promise.all([
      nombreDePilaDeLaCuenta(),
      yaPidioLaApertura(user.id),
    ]);
    return <PrimeraVezV2 nombre={nombre} yaPedido={yaPedido} />;
  }
  const [nombre, paga] = await Promise.all([nombreDePilaDeLaCuenta(), quienPaga()]);
  return (
    <ElegirPlanV2 userId={user.id} nombre={nombre}>
      {paga?.tipo === "web" ? <VerPlanesNavegador /> : null}
    </ElegirPlanV2>
  );
}
