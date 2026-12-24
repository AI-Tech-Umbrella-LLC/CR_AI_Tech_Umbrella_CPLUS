"use client";

import { useActionState, useState } from "react";

import { signInAction, type ActionState } from "@/lib/auth/actions";

const INICIAL: ActionState = { ok: false };

/**
 * Entrar con correo y contraseña, con los campos del mockup (`fld`). Es la acción de siempre
 * (`signInAction`): mismo Supabase, mismo límite de intentos y mismos mensajes; en éxito va a `next`
 * (por omisión `/m`).
 *
 * El correo queda escrito tras un error: React 19 reinicia el formulario al terminar la acción, y
 * sin esto una contraseña equivocada borraba también el correo.
 */
export function AccesoConCorreoV2({ next = "/m" }: { next?: string } = {}) {
  const [estado, accion, entrando] = useActionState(signInAction, INICIAL);
  const [correo, setCorreo] = useState("");
  const error = (campo: string) => estado.fieldErrors?.[campo];

  return (
    <form action={accion} className="mk-col" style={{ gap: 10 }}>
      <input type="hidden" name="next" value={next} />
      {estado.message ? (
        <p className="mk-note mkv-error" role="alert">
          {estado.message}
        </p>
      ) : null}
      <label className="mk-fld">
        Correo electrónico
        <input
          type="email"
          name="email"
          placeholder="nombre@correo.com"
          autoComplete="email"
          inputMode="email"
          required
          value={correo}
          onChange={(e) => setCorreo(e.target.value)}
          aria-invalid={error("email") ? true : undefined}
        />
        {error("email") ? <span className="mkv-error">{error("email")}</span> : null}
      </label>
      <label className="mk-fld">
        Contraseña
        <input
          type="password"
          name="password"
          placeholder="••••••••"
          autoComplete="current-password"
          required
          aria-invalid={error("password") ? true : undefined}
        />
        {error("password") ? <span className="mkv-error">{error("password")}</span> : null}
      </label>
      <button type="submit" className="mk-btn" disabled={entrando} aria-busy={entrando}>
        {entrando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
