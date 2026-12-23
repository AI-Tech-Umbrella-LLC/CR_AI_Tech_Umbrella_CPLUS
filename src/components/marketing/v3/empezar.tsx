import "./empezar.css";
import Link from "next/link";
import type { PaidPlan, Periodo } from "@/lib/plan";
import { EmpezarForm } from "./empezar-form";
import { CabeceraEmpezar, PasosEmpezar } from "./empezar-marco";
import { ReanudarPago, UsarOtraCuenta } from "./empezar-reanudar";
import type { CodigoEnPantalla } from "@/lib/referrals/codigo-en-pantalla";

/**
 * /empezar — paso 1 de 3 del flujo de adquisición: cuenta → pago seguro → listo.
 *
 * Es la puerta a la que llevan TODOS los botones de la landing. Antes cada CTA
 * mandaba al login de la aplicación y quien llegaba con ganas de probar se
 * topaba con un formulario de «ya tenés cuenta». Acá se crea la cuenta y se
 * elige el plan en una sola pantalla, y el siguiente clic ya es Stripe.
 *
 * Misma marca, mismos tokens y misma serif de la landing: la persona no debe
 * sentir que salió del sitio. Sin vidrio ni relieve: en una pantalla donde se
 * escribe una contraseña, lo que vende es la claridad.
 *
 * `reanudar` es el modo de quien ya creó la cuenta pero no terminó de pagar
 * (cerró Stripe, expiró la sesión): no se le vuelve a pedir la contraseña, se
 * le muestra el correo y un solo botón hacia /empezar/pagar.
 */
export function Empezar({
  plan,
  periodo,
  fechaCobro,
  errorPago,
  errorPrecio,
  reanudar,
  codigo = null,
}: {
  plan: PaidPlan;
  periodo: Periodo;
  fechaCobro: string;
  errorPago: boolean;
  /** El período elegido no tiene precio en Stripe: qué decirle a la persona. */
  errorPrecio: string | null;
  reanudar: { email: string; yaUsoPrueba: boolean } | null;
  /** El código de referido. Null con la bandera apagada: sin campo y sin precios con código. */
  codigo?: CodigoEnPantalla | null;
}) {
  return (
    <div className="lp emp">
      <CabeceraEmpezar>
        {reanudar ? null : (
          <Link href="/login" className="emp-ya">
            ¿Ya tenés cuenta? <b>Iniciar sesión</b>
          </Link>
        )}
      </CabeceraEmpezar>

      <main className="wrap emp-main">
        <PasosEmpezar />

        {reanudar ? (
          <>
            {reanudar.yaUsoPrueba ? (
              <>
                <h1>
                  Volvé a <em>entrar</em>.
                </h1>
                <p className="lead">
                  Tu cuenta y tus datos siguen acá. Elegí el plan y reactivá el acceso: la prueba
                  gratis ya la usaste, así que el primer cobro es hoy.
                </p>
              </>
            ) : (
              <>
                <h1>
                  Te faltó <em>un paso</em>.
                </h1>
                <p className="lead">
                  Tu cuenta ya existe. Solo queda registrar la tarjeta para arrancar los 14 días
                  gratis.
                </p>
              </>
            )}
            <ReanudarPago
              plan={plan}
              periodo={periodo}
              email={reanudar.email}
              errorPago={errorPago}
              errorPrecio={errorPrecio}
              yaUsoPrueba={reanudar.yaUsoPrueba}
              codigo={codigo}
            />
            <UsarOtraCuenta plan={plan} periodo={periodo} />
          </>
        ) : (
          <>
            <h1>
              Probá <em>14 días gratis</em>.
            </h1>
            <p className="lead">
              Creá tu cuenta, elegí el plan y registrá la tarjeta. Hoy no pagás nada y podés
              cancelar cuando querás.
            </p>
            <EmpezarForm
              plan={plan}
              periodo={periodo}
              fechaCobro={fechaCobro}
              errorPago={errorPago}
              errorPrecio={errorPrecio}
              codigo={codigo}
            />
          </>
        )}

        <p className="emp-pie fine">
          <Link href="/">← Volver a la portada</Link>
          <span aria-hidden="true"> · </span>
          <Link href="/faqs">Preguntas frecuentes</Link>
        </p>
      </main>
    </div>
  );
}
