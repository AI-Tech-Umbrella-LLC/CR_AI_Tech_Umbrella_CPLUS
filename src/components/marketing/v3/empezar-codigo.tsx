"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HelpTip } from "@/components/shared/help-tip";
import { guardarCodigoReferidoAction } from "@/lib/referrals/acciones";

const AYUDA =
  "Si alguien que ya usa CARTERA+ te pasó su código, escribilo acá: el precio baja y es ese el que se cobra, también en cada renovación. Es opcional.";

/**
 * El código de referido en /empezar. Vive DENTRO del <form> del alta o de «reanudar», así que no
 * es otro <form> (no se pueden anidar): el botón es `type="button"`, llama a la acción y refresca
 * la página para que el servidor pinte los precios con código. El campo no tiene `name`: no viaja
 * con el alta. Un código que no vale solo muestra el aviso; el alta sigue igual.
 */
export function CampoCodigo({ aplicado, codigo }: { aplicado: boolean; codigo: string | null }) {
  const router = useRouter();
  const [valor, setValor] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, empezar] = useTransition();

  if (aplicado) {
    return (
      <p className="emp-codigo-ok" role="status">
        {codigo ? (
          <>
            Código <b>{codigo}</b> aplicado.
          </>
        ) : (
          <>Tu código de referido está aplicado.</>
        )}{" "}
        Los precios de arriba ya son con código.
      </p>
    );
  }

  const aplicar = () => {
    if (!valor.trim()) return;
    setError(null);
    empezar(async () => {
      const r = await guardarCodigoReferidoAction(valor);
      if (!r.ok) {
        setError(r.message);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="emp-codigo">
      <span className="emp-codigo-rotulo">
        Código de referido <small>(opcional)</small>
        <HelpTip text={AYUDA} label="Qué es el código de referido" />
      </span>
      <div className="emp-codigo-fila">
        <input
          type="text"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={20}
          placeholder="Ej.: ABCD2345"
          aria-label="Código de referido"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          onKeyDown={(e) => {
            // Enter acá aplica el código; no debe enviar el alta.
            if (e.key === "Enter") {
              e.preventDefault();
              aplicar();
            }
          }}
          aria-invalid={error ? true : undefined}
        />
        <button
          type="button"
          className="lp-btn lp-btn-ghost emp-codigo-btn"
          onClick={aplicar}
          disabled={pendiente || !valor.trim()}
        >
          {pendiente ? "Revisando…" : "Aplicar"}
        </button>
      </div>
      {error ? (
        <em className="emp-err" role="alert">
          {error} Podés seguir sin código.
        </em>
      ) : null}
    </div>
  );
}
