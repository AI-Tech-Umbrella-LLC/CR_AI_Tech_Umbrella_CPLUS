"use client";

import { useRef } from "react";

import { Ayuda } from "@/modules/financial-base/components/v2/archivo-del-banco/ayuda";
import { PreguntaDeMontos } from "@/modules/financial-base/components/v2/archivo-del-banco/pregunta-de-montos";
import { ResultadoDelArchivo } from "@/modules/financial-base/components/v2/archivo-del-banco/resultado-del-archivo";
import * as textos from "@/modules/financial-base/components/v2/archivo-del-banco/textos-del-archivo";
import {
  ARCHIVOS,
  useArchivoDelBanco,
} from "@/modules/financial-base/components/v2/archivo-del-banco/use-archivo-del-banco";

import { CUR_OPTS, SheetSelect } from "../../components/form-kit";

/**
 * Lo de adentro de la hoja «Importar CSV»: elegir el archivo y, comparado con lo registrado,
 * agregar solo lo que falta. La lógica y el resultado son los mismos que en la web
 * (`archivo-del-banco/`). Se monta al abrir la hoja: cada vez arranca de cero.
 */
export function CsvImportHoja({ currency, onClose }: { currency: string; onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const a = useArchivoDelBanco(currency);
  const n = a.marcadas.size;

  if (a.comparacion)
    return (
      <div style={{ display: "grid", gap: 14 }}>
        <ResultadoDelArchivo
          comparacion={a.comparacion}
          marcadas={a.marcadas}
          alternar={a.alternar}
          quieta={a.ocupado !== null}
          error={a.error}
          hrefPagos="/m/transacciones"
          alSalir={onClose}
        />
        <button
          type="button"
          className="m-btn m-btn-block m-btn-primary"
          disabled={a.ocupado === null && a.hayParaAgregar && n === 0}
          aria-disabled={a.ocupado !== null}
          aria-busy={a.ocupado === "agregando"}
          onClick={() => (a.hayParaAgregar ? void a.agregar() : onClose())}
        >
          {!a.hayParaAgregar
            ? "Listo"
            : a.ocupado === "agregando"
              ? "Agregando…"
              : textos.agregar(n)}
        </button>
      </div>
    );

  if (a.pregunta)
    return (
      <div style={{ display: "grid", gap: 14 }}>
        <PreguntaDeMontos
          pregunta={a.pregunta}
          respuesta={a.respuesta}
          contestar={a.setRespuesta}
          quieta={a.ocupado !== null}
          error={a.error}
        />
        <button
          type="button"
          className="m-btn m-btn-block m-btn-primary"
          disabled={a.respuesta === null}
          aria-disabled={a.ocupado !== null}
          aria-busy={a.ocupado === "comparando"}
          onClick={() => void a.contestar()}
        >
          {a.ocupado === "comparando" ? "Comparando…" : "Comparar el archivo"}
        </button>
      </div>
    );

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <SheetSelect
        name="fallbackCurrency"
        label="Moneda del archivo"
        value={a.moneda}
        options={CUR_OPTS}
        sheetTitle="Moneda del archivo"
        onChange={a.setMoneda}
      />
      <div className="muted" style={{ fontSize: 13, display: "flex", gap: 8 }}>
        Qué tiene que traer el archivo
        <Ayuda
          text={`${textos.AYUDA_COLUMNAS} ${textos.AYUDA_MONEDA}`}
          label="Qué tiene que traer el archivo"
        />
      </div>

      {a.error ? (
        <div role="alert" className="neg" style={{ fontSize: 13, lineHeight: 1.45 }}>
          {a.error}
        </div>
      ) : null}

      <input
        ref={fileRef}
        type="file"
        accept={ARCHIVOS}
        hidden
        aria-hidden
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // permite volver a elegir el mismo archivo
          if (file) void a.elegir(file);
        }}
      />
      <button
        type="button"
        className="m-btn m-btn-block m-btn-primary"
        aria-disabled={a.ocupado !== null}
        aria-busy={a.ocupado === "comparando"}
        onClick={() => fileRef.current?.click()}
      >
        {a.ocupado === "comparando" ? "Comparando…" : "Elegir el archivo CSV"}
      </button>
    </div>
  );
}
