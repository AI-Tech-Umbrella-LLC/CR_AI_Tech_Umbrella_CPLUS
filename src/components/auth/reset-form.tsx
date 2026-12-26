"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  requestPasswordResetAction,
  updatePasswordAction,
  type ActionState,
} from "@/lib/auth/actions";
import { AYUDA_CON_GOOGLE, AYUDA_NO_LLEGO } from "@/lib/auth/textos-restablecer";
import { Field } from "@/components/auth/field";
import { SubmitButton } from "@/components/auth/submit-button";

const initial: ActionState = { ok: false };

/** Solicitud de enlace de restablecimiento. */
export function RequestResetForm() {
  const [state, action] = useActionState(requestPasswordResetAction, initial);

  if (state.ok && state.message) {
    return (
      <div className="auth-success">
        <div className="ok">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 6h16v12H4z" />
            <path d="m4 7 8 6 8-6" />
          </svg>
        </div>
        <h2>Revisá tu correo</h2>
        <p>{state.message}</p>
        <p>{AYUDA_NO_LLEGO}</p>
        <Link href="/login" className="btn btn-primary">
          Volver a iniciar sesión
        </Link>
      </div>
    );
  }

  return (
    <form action={action}>
      <Field
        label="Correo"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="tu@correo.com"
        error={state.fieldErrors?.email}
        required
      />
      <SubmitButton>Enviar enlace</SubmitButton>
      <p className="auth-foot">{AYUDA_CON_GOOGLE}</p>
    </form>
  );
}

/** Definir nueva contraseña (tras seguir el enlace del correo). */
export function UpdatePasswordForm({
  boton = "Actualizar contraseña",
}: {
  /** El texto del botón: el mismo verbo que el título de la pantalla. */
  boton?: string;
} = {}) {
  const [state, action] = useActionState(updatePasswordAction, initial);
  return (
    <form action={action}>
      {state.message ? (
        <div className="auth-msg warn" role="alert">
          {state.message}
        </div>
      ) : null}
      {/* La sesión del enlace se perdió al guardar: reintentar no sirve, hace falta otro enlace. */}
      {state.motivo === "sin_sesion" ? <PedirOtroEnlace /> : null}
      <Field
        label="Nueva contraseña"
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder="Mínimo 8 caracteres"
        error={state.fieldErrors?.password}
        required
      />
      <Field
        label="Confirmar contraseña"
        name="confirm"
        type="password"
        autoComplete="new-password"
        placeholder="Repetí tu contraseña"
        error={state.fieldErrors?.confirm}
        required
      />
      <SubmitButton>{boton}</SubmitButton>
    </form>
  );
}

/** Salida cuando el enlace del correo ya no abre sesión: pedir uno nuevo. */
export function PedirOtroEnlace() {
  return (
    <Link
      href="/reset-password"
      className="btn btn-primary"
      style={{ width: "100%", justifyContent: "center" }}
    >
      Pedir otro enlace
    </Link>
  );
}
