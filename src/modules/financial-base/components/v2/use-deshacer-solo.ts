"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { formatDayMonthTiny, formatMoney } from "@/lib/format";
import { deshacerRegistroSoloAction } from "@/modules/financial-base/api/v2-actions";
import type { RegistradoSolo } from "@/modules/financial-base/services/registro-solo-service";

export const QUE_SON = "Compras que registramos desde el correo de tu banco en los últimos 7 días.";

/** Los céntimos se ven cuando los hay: es el monto exacto que se va a borrar. */
export function montoDe(f: RegistradoSolo): string {
  return formatMoney(f.amount, f.currency, Number.isInteger(f.amount) ? 0 : 2);
}

export function detalleDe(f: RegistradoSolo): string {
  const fecha = formatDayMonthTiny(f.occurredOn);
  return f.sobre ? `${fecha}, en ${f.sobre}` : `${fecha}, sin sobre`;
}

export const comercioDe = (f: RegistradoSolo): string => f.merchant ?? "Compra con tarjeta";

/**
 * «Deshacer» de «Entraron solos», igual en la web y en /m: la piel y el aviso los pone cada una.
 * La fila se va apenas el servidor confirma; mientras tanto no se puede tocar otra.
 */
export function useDeshacerSolo(
  filas: RegistradoSolo[],
  avisar: (texto: string, tono: "bien" | "mal") => void,
) {
  const router = useRouter();
  const [hechos, setHechos] = useState<Set<string>>(() => new Set());
  const [enCurso, setEnCurso] = useState<string | null>(null);
  const [ocupado, startTransition] = useTransition();
  const visibles = filas.filter((f) => !hechos.has(f.id));

  // El botón que se tocó se deshabilita o se va, y el foco se pierde: vuelve al título.
  const titulo = useRef<HTMLElement>(null);
  const estabaOcupado = useRef(false);
  useEffect(() => {
    if (!ocupado && estabaOcupado.current && document.activeElement === document.body) {
      titulo.current?.focus({ preventScroll: true });
    }
    estabaOcupado.current = ocupado;
  }, [ocupado]);

  const deshacer = (id: string) => {
    setEnCurso(id);
    startTransition(async () => {
      try {
        const res = await deshacerRegistroSoloAction(id);
        if (res.ok) {
          setHechos((prev) => new Set(prev).add(id));
          avisar("Listo, volvió a «Pagos por guardar»", "bien");
        } else {
          avisar(res.message ?? "No pudimos deshacerlo. Probá de nuevo.", "mal");
        }
        router.refresh();
      } catch {
        avisar("No pudimos deshacerlo. Revisá la conexión y probá de nuevo.", "mal");
      }
    });
  };

  return {
    visibles,
    titulo,
    deshacer,
    ocupado,
    deshaciendo: (f: RegistradoSolo) => ocupado && enCurso === f.id,
  };
}
