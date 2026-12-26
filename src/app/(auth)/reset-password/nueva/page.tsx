import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { PedirOtroEnlace, UpdatePasswordForm } from "@/components/auth/reset-form";
import { getUser } from "@/lib/auth/session";
import { subtituloSinCorreo } from "@/lib/auth/textos-restablecer";
import { webV2Enabled } from "@/lib/flags";

export const metadata = { title: "Nueva contraseña — CARTERA+" };

/**
 * Destino del enlace de restablecimiento. El canje del enlace ya abrió una sesión temporal, por
 * lo que el usuario puede fijar su nueva contraseña. Sin esa sesión (el enlace venció, ya se usó
 * o se abrió en otro navegador) el formulario no serviría: se ofrece pedir otro enlace.
 *
 * A quien entra solo con Google o Apple se le explica para qué le sirve la contraseña y se le deja
 * seguir sin crearla.
 */
export default async function NewPasswordPage() {
  const user = await getUser();
  if (!user) {
    return (
      <AuthShell
        title="Este enlace venció o ya se usó"
        subtitle="Por seguridad, cada enlace sirve una sola vez y por tiempo limitado. Pedí otro y te lo enviamos a tu correo."
        showTrust={false}
      >
        <PedirOtroEnlace />
      </AuthShell>
    );
  }

  const sinCorreo = subtituloSinCorreo(user.identities);
  if (sinCorreo) {
    return (
      <AuthShell
        titleHTML='Creá una <span class="it">contraseña</span>'
        subtitle={sinCorreo}
        showTrust={false}
        footer={
          // El mismo panel al que lleva guardar la contraseña, y con `replace` por lo mismo:
          // Atrás no debe volver a este formulario.
          <Link
            href={webV2Enabled() ? "/m" : "/dashboard"}
            replace
            style={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}
          >
            Seguir sin contraseña
          </Link>
        }
      >
        <UpdatePasswordForm boton="Crear contraseña" />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      titleHTML='Creá tu <span class="it">nueva contraseña</span>'
      subtitle="Elegí una contraseña segura. Después te llevamos a tu panel."
      showTrust={false}
    >
      <UpdatePasswordForm />
    </AuthShell>
  );
}
