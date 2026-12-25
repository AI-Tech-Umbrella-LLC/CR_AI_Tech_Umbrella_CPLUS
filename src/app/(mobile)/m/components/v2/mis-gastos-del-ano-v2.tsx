"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { formatMoney } from "@/lib/format";
// Ruta directa y no el barrel: componente de cliente, y el barrel re-exporta servicios.
import { addGoalAction } from "@/modules/control/api/actions";

import {
  NOMBRES_DE_LOS_MESES,
  PLANTILLAS,
  decimalesDelAporte,
  totalPorMes,
  validarFila,
  yaLoTenes,
  type FilaDeGasto,
  type PlantillaDeGasto,
} from "../../lib/gastos-del-ano";
import { AyudaV2 } from "./ayuda-v2";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

type Estado = { marcada: boolean; nombre: string; monto: string; mes: number | null };

const estadoInicial = (): Record<string, Estado> =>
  Object.fromEntries(
    PLANTILLAS.map((p) => [p.id, { marcada: false, nombre: "", monto: "", mes: p.mes }]),
  );

const filaDe = (p: PlantillaDeGasto, e: Estado): FilaDeGasto => ({
  nombre: p.libre ? e.nombre : p.nombre,
  libre: p.libre,
  monto: e.monto,
  mes: e.mes,
});

const POR_QUE_APARTAR =
  "Un gasto que llega una vez al año pesa menos partido en meses. Si apartás un poco cada mes, cuando llega la fecha la plata ya está y no sale toda del mismo mes. Crear el fondo no mueve plata: arranca en cero y le aportás cuando quieras.";

/**
 * La píldora «Mis gastos del año» de Planes · Fondos y su hoja: marcar los gastos que llegan una
 * vez al año (marchamo, entrada a clases…), con su monto y su mes, y crear de una vez un fondo
 * anual por cada uno con `addGoalAction`. Las cuentas son de `lib/gastos-del-ano`.
 */
export function MisGastosDelAnoV2({
  moneda,
  hoyISO,
  nombresDeFondos,
}: {
  /** La moneda principal, la misma de la pantalla. */
  moneda: string;
  hoyISO: string;
  /** Los fondos que ya existen: esas filas dicen «Ya lo tenés». */
  nombresDeFondos: string[];
}) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [pendiente, iniciar] = useTransition();
  const [abierta, setAbierta] = useState(false);
  const [estado, setEstado] = useState(estadoInicial);
  const [error, setError] = useState<string | null>(null);
  // Los creados en esta hoja, por si la pantalla todavía no se refrescó: reintentar no duplica.
  const [creados, setCreados] = useState<string[]>([]);
  const existentes = [...nombresDeFondos, ...creados];

  const cambiar = (id: string, cambio: Partial<Estado>) => {
    setError(null);
    setEstado((s) => ({ ...s, [id]: { ...s[id]!, ...cambio } }));
  };

  const marcadas = PLANTILLAS.filter((p) => {
    const e = estado[p.id]!;
    return e.marcada && !(!p.libre && yaLoTenes(p.nombre, existentes));
  });
  const filas = marcadas.map((p) => filaDe(p, estado[p.id]!));
  const total = totalPorMes(filas, hoyISO, moneda);

  const guardar = () => {
    if (marcadas.length === 0) {
      setError("Marcá al menos un gasto.");
      return avisar("Marcá al menos un gasto.", "mal");
    }
    const validadas = filas.map((f) => validarFila(f, hoyISO, moneda));
    const invalida = validadas.find((v) => !v.ok);
    if (invalida && !invalida.ok) {
      setError(invalida.error);
      return avisar(invalida.error, "mal");
    }
    const deLasPlantillas = filas.filter((f) => !f.libre).map((f) => f.nombre);
    const repetida = filas.find(
      (f) => f.libre && yaLoTenes(f.nombre, [...existentes, ...deLasPlantillas]),
    );
    if (repetida) {
      const texto = `Ya tenés un fondo que se llama ${repetida.nombre.trim()}.`;
      setError(texto);
      return avisar(texto, "mal");
    }

    iniciar(async () => {
      const guardados: string[] = [];
      const faltan: string[] = [];
      // Uno detrás de otro: si alguno falla, los anteriores ya quedaron.
      for (const [i, p] of marcadas.entries()) {
        const v = validadas[i]!;
        if (!v.ok) continue;
        const res = await addGoalAction(v.carga).catch(() => ({ ok: false as const }));
        if (res.ok) {
          guardados.push(p.id);
          setCreados((c) => [...c, v.carga.name]);
        } else {
          faltan.push(v.carga.name);
        }
      }
      setEstado((s) => {
        const sig = { ...s };
        for (const id of guardados) sig[id] = { ...sig[id]!, marcada: false };
        return sig;
      });
      if (faltan.length === 0) {
        const texto =
          guardados.length === 1 ? "Fondo creado" : `Se crearon ${guardados.length} fondos`;
        avisar(texto, "bien");
        setEstado(estadoInicial);
        setError(null);
        setAbierta(false);
        router.refresh();
        return;
      }
      const texto =
        (guardados.length > 0
          ? `${guardados.length === 1 ? "Se creó 1 fondo" : `Se crearon ${guardados.length} fondos`}. `
          : "") + `Quedan por guardar: ${faltan.join(", ")}. Probá de nuevo.`;
      setError(texto);
      avisar(texto, "mal");
      if (guardados.length > 0) router.refresh();
    });
  };

  return (
    <>
      <button
        type="button"
        className="mk-pl"
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
        data-mis-gastos-del-ano
      >
        Mis gastos del año
      </button>
      <HojaV2 abierta={abierta} titulo="Mis gastos del año" alCerrar={() => setAbierta(false)}>
        <div className="mk-r mk-note">
          Marcá los que te llegan una vez al año{" "}
          <AyudaV2 titulo="Por qué apartar cada mes">{POR_QUE_APARTAR}</AyudaV2>
        </div>

        {PLANTILLAS.map((p) => {
          const e = estado[p.id]!;
          const loTenes = !p.libre && yaLoTenes(p.nombre, existentes);
          const nombre = p.libre ? e.nombre.trim() || "otro gasto" : p.nombre;
          return (
            <div className="mk-col" style={{ gap: 8 }} key={p.id} data-gasto-del-ano={p.id}>
              <div className="mk-r mk-sp">
                <label className="mk-r">
                  <input
                    type="checkbox"
                    checked={e.marcada && !loTenes}
                    disabled={loTenes || pendiente}
                    onChange={(ev) => cambiar(p.id, { marcada: ev.target.checked })}
                  />
                  <b>{p.nombre}</b>
                </label>
                {loTenes ? <span className="mk-note">Ya lo tenés</span> : null}
              </div>
              {e.marcada && !loTenes ? (
                <>
                  {p.libre ? (
                    <label className="mk-fld">
                      Nombre del gasto
                      <input
                        autoComplete="off"
                        maxLength={120}
                        value={e.nombre}
                        onChange={(ev) => cambiar(p.id, { nombre: ev.target.value })}
                      />
                    </label>
                  ) : null}
                  <label className="mk-fld">
                    Monto de {nombre} ({moneda})
                    <input
                      inputMode="decimal"
                      autoComplete="off"
                      value={e.monto}
                      onChange={(ev) => cambiar(p.id, { monto: ev.target.value })}
                    />
                  </label>
                  <div
                    className="mk-r"
                    style={{ flexWrap: "wrap" }}
                    role="group"
                    aria-label={`Mes de ${nombre}`}
                  >
                    {NOMBRES_DE_LOS_MESES.map((m, i) => (
                      <button
                        type="button"
                        key={m}
                        className={e.mes === i + 1 ? "mk-pl mk-on" : "mk-pl"}
                        aria-pressed={e.mes === i + 1}
                        aria-label={m}
                        onClick={() => cambiar(p.id, { mes: i + 1 })}
                      >
                        {m.slice(0, 3)}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          );
        })}

        {error ? (
          <span className="mk-note" role="alert" data-error>
            {error}
          </span>
        ) : null}

        <div className="mk-r mk-sp" aria-live="polite" data-total-por-mes>
          <b>
            Apartá {formatMoney(total, moneda, total % 1 === 0 ? 0 : decimalesDelAporte(moneda))}{" "}
            por mes
          </b>
        </div>
        <button type="button" className="mk-btn" disabled={pendiente} onClick={guardar}>
          Crear fondos
        </button>
      </HojaV2>
      {aviso}
    </>
  );
}
