"use client";

/**
 * Deshace un cambio a un plan menor antes de que entre. La página lo monta siempre que pueda haber
 * uno, no solo cuando lo hay: al deshacerlo el botón se va, y el «Listo» tiene que quedar a la vista.
 */
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PLAN_LABEL, type Plan } from "@/lib/plan";
import { cancelarBajadaAction } from "@/modules/account/api/subscription-actions";

export function SeguirEnPlanButton({ actual, programado }: { actual: Plan; programado: boolean }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);

  if (!programado && !listo && !error) return null;
  return (
    <div style={{ marginTop: 14 }}>
      {programado ? (
        <button
          type="button"
          className="btn btn-ghost"
          disabled={pendiente}
          onClick={() =>
            empezar(async () => {
              setError(null);
              setListo(null);
              const r = await cancelarBajadaAction();
              if (!r.ok) {
                setError(r.message ?? "No pudimos deshacer el cambio. Intentá de nuevo.");
                return;
              }
              setListo(r.message ?? `Listo: seguís en ${PLAN_LABEL[actual]}.`);
              router.refresh();
            })
          }
        >
          {pendiente ? "Deshaciendo…" : `Seguir en ${PLAN_LABEL[actual]}`}
        </button>
      ) : null}
      {listo && !programado ? (
        <p role="status" style={{ fontSize: 12.5, margin: 0, color: "var(--pos)" }}>
          {listo}
        </p>
      ) : null}
      {error ? (
        <p role="alert" style={{ fontSize: 12.5, margin: "8px 0 0", color: "var(--neg)" }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
