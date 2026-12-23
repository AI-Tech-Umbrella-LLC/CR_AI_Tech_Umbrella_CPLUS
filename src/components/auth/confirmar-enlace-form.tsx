"use client";

import { useActionState } from "react";
import { confirmarEnlaceAction, type ActionState } from "@/lib/auth/actions";
import type { EnlaceCorreo } from "@/lib/auth/enlace-correo";
import { SubmitButton } from "@/components/auth/submit-button";

const initial: ActionState = { ok: false };

/** Botón que canjea el enlace del correo. Hasta que se toca, el enlace sigue sin usarse. */
export function ConfirmarEnlaceForm({ enlace }: { enlace: EnlaceCorreo }) {
  const [state, action] = useActionState(confirmarEnlaceAction, initial);
  return (
    <form action={action}>
      {state.message ? (
        <div className="auth-msg warn" role="alert">
          {state.message}
        </div>
      ) : null}
      <input type="hidden" name="token_hash" value={enlace.tokenHash} />
      <input type="hidden" name="type" value={enlace.type} />
      <input type="hidden" name="next" value={enlace.next} />
      <SubmitButton>Continuar</SubmitButton>
    </form>
  );
}
