"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

// Ruta directa y no el barrel: componente de cliente, y el barrel re-exporta servicios.
import { editAssetAction } from "@/modules/rich-life/api/actions";
import { formatMoney } from "@/lib/format";

import { cargaDelValor, valorInicial, type ActivoEditable } from "../../lib/valor-de-activo";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

/**
 * Un renglón de «De qué está hecho» cuya clase tiene activos anotados a mano (un vehículo, una
 * propiedad): el mismo renglón del mockup y, al tocarlo, su hoja para actualizar el valor de cada
 * uno con `editAssetAction`, en su moneda propia. Agregar o borrar un activo sigue en
 * «Administrar patrimonio».
 */
export function ClaseDeActivosV2({
  etiqueta,
  monto,
  color,
  activos,
}: {
  etiqueta: string;
  monto: string;
  color: string;
  activos: ActivoEditable[];
}) {
  const [abierta, setAbierta] = useState(false);
  const [aviso, avisar] = useAvisoV2();
  return (
    <>
      <button
        type="button"
        className="mk-r mk-sp mkv-fila-tocable"
        aria-haspopup="dialog"
        data-clase-editable={etiqueta}
        onClick={() => setAbierta(true)}
      >
        <span className="mk-r">
          <i className="mk-dt" style={{ background: color }} />
          {etiqueta}
        </span>
        <span className="mk-num">{monto}</span>
      </button>
      <HojaV2 abierta={abierta} titulo={etiqueta} alCerrar={() => setAbierta(false)}>
        <span className="mk-note">
          Actualizá lo que vale hoy cada uno; el patrimonio se recalcula.
        </span>
        {activos.map((a) => (
          <ValorDeActivo
            key={a.id}
            activo={a}
            avisar={avisar}
            alGuardar={() => setAbierta(false)}
          />
        ))}
      </HojaV2>
      {aviso}
    </>
  );
}

function ValorDeActivo({
  activo,
  avisar,
  alGuardar,
}: {
  activo: ActivoEditable;
  avisar: (texto: string, tono?: "bien" | "mal") => void;
  alGuardar: () => void;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [texto, setTexto] = useState(() => valorInicial(activo));
  const guardar = () => {
    const r = cargaDelValor(activo, texto);
    if (!r.ok) return avisar(r.error, "mal");
    iniciar(async () => {
      const res = await editAssetAction(activo.id, r.carga);
      avisar(
        res.ok
          ? `${activo.name}: ${formatMoney(r.carga.value, activo.currency, 0)}`
          : (res.message ?? "No se pudo guardar. Probá de nuevo."),
        res.ok ? "bien" : "mal",
      );
      if (res.ok) {
        alGuardar();
        router.refresh();
      }
    });
  };
  return (
    <div className="mk-r" style={{ alignItems: "flex-end" }} data-activo={activo.id}>
      <label className="mk-fld mk-gr1">
        {activo.name} ({activo.currency})
        <input
          inputMode="decimal"
          autoComplete="off"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
      </label>
      <button
        type="button"
        className="mk-pl"
        style={{ height: 50 }}
        disabled={pendiente}
        onClick={guardar}
      >
        Guardar
      </button>
    </div>
  );
}
