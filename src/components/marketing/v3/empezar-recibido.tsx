import { CabeceraEmpezar } from "./empezar-marco";

/**
 * El pago está hecho y el plan todavía no quedó guardado de nuestro lado. La persona no puede
 * volver a la pantalla de pagar: acá se le dice que espere y con qué revisar.
 *
 * `actualizar` es la misma dirección en la que está: volver a pedirla reintenta la activación. Va
 * como `<a>` y no como `<Link>`, que podría precargarla sola, ni como `<form>`: si el reintento
 * terminara en Stripe, la CSP (`form-action 'self'`) lo bloquearía sin decir nada.
 */
export function PagoRecibido({ actualizar }: { actualizar: string }) {
  return (
    <div className="lp emp">
      <CabeceraEmpezar />
      <main className="wrap emp-main">
        <h1>Recibimos tu pago.</h1>
        <p className="lead">
          Estamos activando tu plan: puede tardar unos minutos. No hace falta que pagues de nuevo.
        </p>
        <div className="emp-form">
          <a href={actualizar} className="lp-btn btn-green btn-lg">
            Actualizar
          </a>
        </div>
      </main>
    </div>
  );
}
