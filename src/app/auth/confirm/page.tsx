import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { ConfirmarEnlaceForm } from "@/components/auth/confirmar-enlace-form";
import { leerEnlaceCorreo } from "@/lib/auth/enlace-correo";

export const metadata = {
  title: "Restablecer contraseña — CARTERA+",
  robots: { index: false, follow: false },
};

type Params = Record<string, string | string[] | undefined>;

/**
 * Destino del enlace del correo de restablecimiento.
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
  const enlace = leerEnlaceCorreo({
    type: params.type,
    tokenHash: params.token_hash,
    next: params.next,
  });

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
        <Link
          href="/reset-password"
          className="btn btn-primary"
          style={{ width: "100%", justifyContent: "center" }}
        >
          Pedir otro enlace
        </Link>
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
