"use client";

import { useRef, useState } from "react";

import { useCaptureCurrency } from "@/components/layout/currency-context";
import { Icon } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";
import { CURRENCY_OPTIONS } from "@/lib/format";
import type { Account } from "@/modules/financial-base/types";

import { Ayuda } from "./ayuda";
import { PreguntaDeMontos } from "./pregunta-de-montos";
import { ResultadoDelArchivo } from "./resultado-del-archivo";
import * as textos from "./textos-del-archivo";
import { ARCHIVOS, useArchivoDelBanco } from "./use-archivo-del-banco";

const ETIQUETA = { display: "inline-flex", alignItems: "center", gap: 8 } as const;

/** La ventana «Importar CSV» de la web: misma lógica y mismo resultado que la hoja de /m. */
export function VentanaDelArchivo({
  onClose,
  accounts,
}: {
  onClose: () => void;
  accounts: Account[];
}) {
  const principal = useCaptureCurrency();
  const fileRef = useRef<HTMLInputElement>(null);
  // La moneda por defecto es la principal (estable), nunca la de visualización.
  const a = useArchivoDelBanco(principal);
  // Cuenta a la que caen las filas: el archivo no trae columna de cuenta. Por defecto, la
  // predeterminada, igual que el gasto manual.
  const [accountId, setAccountId] = useState(
    accounts.find((c) => c.isDefault)?.id ?? accounts[0]?.id ?? "",
  );
  const n = a.marcadas.size;

  if (a.comparacion)
    return (
      <Modal title="Importar CSV" onClose={onClose}>
        <div className="modal-body">
          <ResultadoDelArchivo
            comparacion={a.comparacion}
            marcadas={a.marcadas}
            alternar={a.alternar}
            quieta={a.ocupado !== null}
            error={a.error}
            hrefPagos="/transacciones#por-revisar"
            alSalir={onClose}
          />
          {a.hayParaAgregar ? (
            <div className="fld" style={{ marginTop: 16 }}>
              <label className="fld-label" htmlFor="csv-account">
                Cuenta
              </label>
              <select
                id="csv-account"
                className="sel"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                <option value="">Sin cuenta específica</option>
                {accounts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.isDefault ? " (predeterminada)" : ""}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
        <div className="modal-foot">
          <button
            type="button"
            className="btn btn-primary"
            disabled={a.ocupado === null && a.hayParaAgregar && n === 0}
            aria-disabled={a.ocupado !== null}
            aria-busy={a.ocupado === "agregando"}
            onClick={() => (a.hayParaAgregar ? void a.agregar(accountId || undefined) : onClose())}
          >
            {!a.hayParaAgregar
              ? "Listo"
              : a.ocupado === "agregando"
                ? "Agregando…"
                : textos.agregar(n)}
          </button>
        </div>
      </Modal>
    );

  if (a.pregunta)
    return (
      <Modal title="Importar CSV" onClose={onClose}>
        <div className="modal-body">
          <PreguntaDeMontos
            pregunta={a.pregunta}
            respuesta={a.respuesta}
            contestar={a.setRespuesta}
            quieta={a.ocupado !== null}
            error={a.error}
          />
        </div>
        <div className="modal-foot">
          <button
            type="button"
            className="btn btn-primary"
            disabled={a.respuesta === null}
            aria-disabled={a.ocupado !== null}
            aria-busy={a.ocupado === "comparando"}
            onClick={() => void a.contestar()}
          >
            {a.ocupado === "comparando" ? "Comparando…" : "Comparar el archivo"}
          </button>
        </div>
      </Modal>
    );

  return (
    <Modal title="Importar CSV" onClose={onClose}>
      <div className="modal-body">
        <div className="fld">
          <span style={ETIQUETA}>
            <label className="fld-label" htmlFor="csv-fallback-cur">
              Moneda del archivo
            </label>
            <Ayuda text={textos.AYUDA_MONEDA} label="Cuándo se usa la moneda" />
          </span>
          <select
            id="csv-fallback-cur"
            className="sel"
            value={a.moneda}
            onChange={(e) => a.setMoneda(e.target.value)}
          >
            {CURRENCY_OPTIONS.map((o) => (
              <option key={o.code} value={o.code}>
                {o.code}
                {o.code === principal ? " (principal)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="muted" style={{ ...ETIQUETA, fontSize: 13, marginTop: 12 }}>
          Qué tiene que traer el archivo
          <Ayuda text={textos.AYUDA_COLUMNAS} label="Qué tiene que traer el archivo" />
        </div>
        {a.error ? (
          <div role="alert" style={{ fontSize: 13, marginTop: 12, color: "var(--neg-texto)" }}>
            {a.error}
          </div>
        ) : null}
      </div>
      <div className="modal-foot">
        <input
          ref={fileRef}
          type="file"
          accept={ARCHIVOS}
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // permite volver a elegir el mismo archivo
            if (file) void a.elegir(file);
          }}
        />
        <button
          type="button"
          className="btn btn-primary"
          aria-disabled={a.ocupado !== null}
          aria-busy={a.ocupado === "comparando"}
          onClick={() => fileRef.current?.click()}
        >
          <Icon name="upload" width={2} />{" "}
          {a.ocupado === "comparando" ? "Comparando…" : "Elegir el archivo CSV"}
        </button>
      </div>
    </Modal>
  );
}
