import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { RequestResetForm } from "@/components/auth/reset-form";

export const metadata = { title: "Restablecer contraseña — CARTERA+" };

export default function ResetPasswordPage() {
  return (
    <AuthShell
      titleHTML='Restablecé tu <span class="it">contraseña</span>'
      subtitle="Ingresá tu correo y te enviamos un enlace seguro para crear una contraseña nueva."
      footer={
        <>
          ¿La recordaste? <Link href="/login">Volver a iniciar sesión</Link>
        </>
      }
    >
      <RequestResetForm />
    </AuthShell>
  );
}
