import { AuthShell } from "@/components/auth/auth-shell";
import { PedirOtroEnlace, UpdatePasswordForm } from "@/components/auth/reset-form";
import { getUser } from "@/lib/auth/session";

export const metadata = { title: "Nueva contraseña — CARTERA+" };

/**
 * Destino del enlace de restablecimiento. El canje del enlace ya abrió una sesión temporal, por
 * lo que el usuario puede fijar su nueva contraseña. Sin esa sesión (el enlace venció, ya se usó
 * o se abrió en otro navegador) el formulario no serviría: se ofrece pedir otro enlace.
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
