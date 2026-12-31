import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { ConfirmarEnlaceForm } from "@/components/auth/confirmar-enlace-form";
import { signOutAction } from "@/lib/auth/actions";
import { leerEnlaceCorreo } from "@/lib/auth/enlace-correo";
import { getUser } from "@/lib/auth/session";

export const metadata = {
  title: "Enlace de tu correo — CARTERA+",
  robots: { index: false, follow: false },
};

const BOTON = { width: "100%", justifyContent: "center" } as const;

type Params = Record<string, string | string[] | undefined>;

/**
 * Destino de los enlaces de correo: restablecer la contraseña y confirmar el alta.
 *
 * Abrirla NO canjea el enlace, a propósito: es de un solo uso, y los lectores de correo que
 * visitan los enlaces para revisarlos lo gastaban antes que la persona. El canje ocurre recién
 * al tocar «Continuar» (`confirmarEnlaceAction`, un POST). Y como usa `token_hash` y no el
 * `code` de PKCE, no depende del navegador que pidió el correo.
 */
export default async function ConfirmarEnlacePage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const params = await searchParams;
  if (params.error === "otro-navegador") {
    return <OtroNavegador otraCuenta={Boolean(await getUser())} />;
  }

  const enlace = leerEnlaceCorreo({
    type: params.type,
    tokenHash: params.token_hash,
    next: params.next,
  });

  if (!enlace && params.type === "signup") {
    return (
      <AuthShell
        title={
          params.error === "vencido" ? "Este enlace venció o ya se usó" : "Este enlace no es válido"
        }
        subtitle="Si ya confirmaste tu correo, entrá con tu correo y tu contraseña. Si todavía no, registrate de nuevo con el mismo correo y te enviamos otro enlace."
        showTrust={false}
      >
        <Link href="/login" className="btn btn-primary" style={BOTON}>
          Iniciar sesión
        </Link>
      </AuthShell>
    );
  }

  if (!enlace) {
    const vencido = params.error === "vencido";
    return (
      <AuthShell
        title={vencido ? "Este enlace venció o ya se usó" : "Este enlace no es válido"}
        subtitle={
          vencido
            ? "Por seguridad, cada enlace sirve una sola vez y por tiempo limitado. Pedí otro y te lo enviamos a tu correo. Si pediste más de uno, abrí el correo más nuevo."
            : "Puede que se haya copiado incompleto. Abrilo de nuevo desde el correo o pedí otro."
        }
        showTrust={false}
      >
        <Link href="/reset-password" className="btn btn-primary" style={BOTON}>
          Pedir otro enlace
        </Link>
      </AuthShell>
    );
  }

  if (enlace.type === "signup") {
    return (
      <AuthShell
        titleHTML='Confirmá tu <span class="it">correo</span>'
        subtitle="Tocá «Continuar» para activar tu cuenta y entrar."
        showTrust={false}
      >
        <ConfirmarEnlaceForm enlace={enlace} />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      titleHTML='Restablecé tu <span class="it">contraseña</span>'
      subtitle="Tocá «Continuar» para elegir una contraseña nueva."
      showTrust={false}
    >
      <ConfirmarEnlaceForm enlace={enlace} />
    </AuthShell>
  );
}

/**
 * El enlace se abrió en un navegador distinto del que lo pidió. Con otra cuenta abierta, «Iniciar
 * sesión» rebotaría a esa cuenta: por eso primero se cierra, y solo si la persona lo toca.
 */
function OtroNavegador({ otraCuenta }: { otraCuenta: boolean }) {
  return (
    <AuthShell
      title="Falta un paso para entrar"
      subtitle={
        "Este enlace se abrió en un navegador distinto del que lo pidió. Si estabas confirmando tu correo, ya quedó confirmado: entrá con tu correo y tu contraseña." +
        (otraCuenta ? " En este navegador hay otra cuenta abierta." : "")
      }
      showTrust={false}
    >
      {otraCuenta ? (
        <form action={signOutAction.bind(null, "/login")}>
          <button type="submit" className="btn btn-primary" style={BOTON}>
            Cerrar esa cuenta y entrar con la mía
          </button>
        </form>
      ) : (
        <Link href="/login" className="btn btn-primary" style={BOTON}>
          Iniciar sesión
        </Link>
      )}
    </AuthShell>
  );
}
