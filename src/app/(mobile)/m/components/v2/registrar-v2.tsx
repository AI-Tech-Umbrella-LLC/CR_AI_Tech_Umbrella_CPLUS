"use client";

// La hoja puede abrirse sobre una pantalla que todavía no es del mockup: trae sus estilos con ella.
import "../../mockup-v2.css";
import { sinRepetir } from "@/lib/alta-sin-repetir";
import "../../mockup-v2-vivo.css";
import "../../tokens-semanticos-v2.css";
import "../../direccion-c-v2.css";
import "../../estados-v2.css";
import "../../movimiento-v2.css";

import { useEffect, useRef, useState, useId } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { dejarReciboPendiente } from "@/components/ai/recibo-pendiente";
import { useCaptureToday } from "@/components/tz/timezone-context";
import { vibrar } from "@/lib/capacitor/haptica";
import { sePuedeRepartir, type IngresoARepartir } from "@/lib/dia-de-pago/reparto";
import { diaDePagoEnabled } from "@/lib/flags";
import { currencySymbol, formatMoney } from "@/lib/format";
import {
  addTransactionAction,
  addTransferAction,
  getIncomeFormDataAction,
  getSpendFormDataAction,
  receivePartialIncomeAction,
} from "@/modules/financial-base/api/v2-actions";
import {
  sobrePreviewText,
  sobreRemainingText,
  type SobreRemaining,
} from "@/modules/financial-base/engine/sobre-remaining-copy";
import { useSobrePreview } from "@/modules/financial-base/components/v2/use-sobre-preview";

import { glifoDelMovimiento } from "../../lib/flujo-transacciones-v2";
import {
  TECLAS,
  TIPOS,
  avisoDeGuardado,
  cargaDeRegistro,
  fechasParaElegir,
  montoALaVista,
  nombreDeTecla,
  rotuloDeFecha,
  rotuloDeGuardar,
  sobresParaElegir,
  teclear,
  type EstadoDeRegistro,
  type SobreParaElegir,
  type TipoDeRegistro,
} from "../../lib/registrar-v2";
import { GlifoV2 } from "./glifo-v2";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

/** Día de pago (H-08): solo se trae después de guardar un ingreso, con la bandera encendida. */
const RepartirIngresoV2 = dynamic(() =>
  import("./repartir-ingreso-v2").then((m) => m.RepartirIngresoV2),
);

/** Lo que la hoja necesita para ofrecer sobres, fuentes y cuentas. */
export type DatosDeRegistrar = {
  moneda: string;
  sobres: SobreParaElegir[];
  cuentas: { id: string; nombre: string; moneda: string; porDefecto: boolean }[];
  fuentes: { id: string; nombre: string; moneda: string }[];
};

/** Los datos de siempre de los formularios de gasto e ingreso, en la forma que usa la hoja. */
async function cargarDatos(): Promise<DatosDeRegistrar> {
  const [gasto, ingreso] = await Promise.all([getSpendFormDataAction(), getIncomeFormDataAction()]);
  return {
    moneda: gasto.currency,
    sobres: sobresParaElegir(gasto.jars),
    cuentas: gasto.accounts.map((c) => ({
      id: c.id,
      nombre: c.name,
      moneda: c.currency,
      porDefecto: c.isDefault,
    })),
    fuentes: ingreso.sources.map((f) => ({ id: f.id, nombre: f.name, moneda: f.currency })),
  };
}

/** La cuenta marcada como la de siempre; si no hay ninguna marcada, la primera. */
function cuentaPorDefecto(d: DatosDeRegistrar | null | undefined): string | null {
  return (d?.cuentas.find((c) => c.porDefecto) ?? d?.cuentas[0])?.id ?? null;
}

type Eleccion = "sobre" | "fecha" | "cuenta" | "fuente" | "desde" | "hacia";
const TITULO_DE_ELECCION: Record<Eleccion, string> = {
  sobre: "¿De qué sobre?",
  fecha: "¿Qué día fue?",
  cuenta: "¿De qué cuenta salió?",
  fuente: "¿De dónde viene?",
  desde: "¿De qué cuenta sale?",
  hacia: "¿A qué cuenta va?",
};

/** El nombre de cada dato, encima de su píldora: sin él no se entendía que ahí se cambia. */
const NOMBRE_DEL_DATO: Record<Eleccion, string> = {
  sobre: "Sobre",
  fecha: "Fecha",
  cuenta: "Cuenta",
  fuente: "Fuente",
  desde: "Sale de",
  hacia: "Va a",
};

/**
 * La hoja «Registrar un movimiento» de `/m` v2: el mockup `Registrar.dc.html`, con su marcado y
 * sus clases. Tres tipos, el monto con su teclado, las píldoras de lo que falta decir y «Guardar».
 *
 * Guarda con las acciones de siempre (un gasto a un sobre, lo recibido de una fuente, un traslado
 * entre cuentas). Lo que el mockup no dibuja y la app ya hacía —ponerle nombre al gasto, otra
 * moneda, el pago de una deuda, el aporte a una meta o a una inversión, una prima— queda a un
 * toque, en «Más opciones», que abre el menú anterior.
 *
 * El «+» que la abre es `BotonRegistrarV2`: esta hoja va en su propio trozo de JS y se trae
 * aparte, para no pesarle al arranque de cada pantalla.
 */
export function RegistrarV2({
  abierta,
  vez,
  alCerrar,
  alPedirMasOpciones,
  datosIniciales,
}: {
  abierta: boolean;
  /** Cuántas veces se abrió: cada vez arranca en cero y en hoy. */
  vez: number;
  alCerrar: () => void;
  alPedirMasOpciones: () => void;
  /** Los datos ya resueltos, si quien la monta los tiene (así se mide contra el mockup sin sesión). */
  datosIniciales?: DatosDeRegistrar;
}) {
  const router = useRouter();
  const uid = useId();
  const hoy = useCaptureToday();
  const [aviso, avisar] = useAvisoV2();
  const foto = useRef<HTMLInputElement>(null);

  const [datos, setDatos] = useState<DatosDeRegistrar | null>(datosIniciales ?? null);
  const [eligiendo, setEligiendo] = useState<Eleccion | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [porRepartir, setPorRepartir] = useState<IngresoARepartir | null>(null);
  const [repartiendo, setRepartiendo] = useState(false);
  const [e, setE] = useState<EstadoDeRegistro>(() => {
    const porDefecto = cuentaPorDefecto(datosIniciales);
    return {
      tipo: "gasto",
      monto: "",
      fecha: hoy(),
      sobreId: null,
      cuentaId: porDefecto,
      fuenteId: null,
      desdeId: porDefecto,
      haciaId: null,
    };
  });
  const cambiar = (parte: Partial<EstadoDeRegistro>) => setE((v) => ({ ...v, ...parte }));

  // La hoja nace cerrada y abre en el cuadro siguiente: si naciera abierta —el primer toque puede
  // llegar antes de que este trozo esté traído— aparecería de golpe, sin subir con su resorte.
  const [lista, setLista] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setLista(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // Cada vez que se abre arranca en cero, en hoy y SIN sobre, fuente ni destino: si quedaran los de
  // la vez anterior, un gasto caería en el sobre equivocado sin que nadie lo eligiera. La cuenta de
  // la que sale sí queda: es casi siempre la misma.
  const [vezVista, setVezVista] = useState(vez);
  if (vez !== vezVista) {
    setVezVista(vez);
    setE((v) => ({
      ...v,
      monto: "",
      fecha: hoy(),
      sobreId: null,
      fuenteId: null,
      haciaId: null,
    }));
  }

  // Los sobres, las fuentes y las cuentas se piden la primera vez que se abre. Si fallan, se
  // vuelven a pedir recién al abrirla de nuevo: no en cada pintada.
  const pidiendo = useRef(false);
  useEffect(() => {
    if (!abierta || datos || pidiendo.current) return;
    pidiendo.current = true;
    cargarDatos()
      .then((d) => {
        setDatos(d);
        // La cuenta de la que sale la plata arranca en la de siempre; se puede cambiar.
        const porDefecto = cuentaPorDefecto(d);
        setE((v) => ({
          ...v,
          cuentaId: v.cuentaId ?? porDefecto,
          desdeId: v.desdeId ?? porDefecto,
        }));
      })
      .catch(() => avisar("No pudimos cargar tus sobres y cuentas", "mal"));
  }, [abierta, datos, avisar]);
  const cerrar = () => {
    setEligiendo(null);
    if (!datos) pidiendo.current = false;
    alCerrar();
  };

  const sobre = datos?.sobres.find((s) => s.id === e.sobreId) ?? null;
  const fuente = datos?.fuentes.find((f) => f.id === e.fuenteId) ?? null;
  const cuenta = (id: string | null) => datos?.cuentas.find((c) => c.id === id) ?? null;
  // El símbolo acompaña a la moneda en la que se va a guardar: la principal para un gasto, la de
  // la fuente para un ingreso, la de la cuenta de origen para un traslado.
  const moneda =
    (e.tipo === "ingreso"
      ? fuente?.moneda
      : e.tipo === "traslado"
        ? cuenta(e.desdeId)?.moneda
        : datos?.moneda) ??
    datos?.moneda ??
    "CRC";

  // Vista previa del sobre ANTES de guardar: «te quedarían…» o «con este gasto te pasarías…».
  const vistaPrevia = useSobrePreview({
    activo: abierta && e.tipo === "gasto",
    categoryId: e.sobreId,
    occurredOn: e.fecha,
    amount: Number(e.monto || "0"),
    currency: moneda,
  });
  const textoVista = sobrePreviewText(vistaPrevia, formatMoney);

  const guardar = async () => {
    if (guardando) return;
    const r = cargaDeRegistro(e, {
      principal: datos?.moneda ?? "CRC",
      deLaCuenta: (id) => cuenta(id)?.moneda ?? null,
    });
    if ("falta" in r) {
      avisar(r.falta, "mal");
      return;
    }
    setGuardando(true);
    try {
      const res =
        r.tipo === "gasto"
          ? await sinRepetir(addTransactionAction, r.carga)
          : r.tipo === "ingreso"
            ? await sinRepetir(receivePartialIncomeAction, r.carga)
            : await addTransferAction(r.carga);
      if (!res.ok) {
        avisar(
          res.message ?? Object.values(res.fieldErrors ?? {})[0] ?? "No se pudo guardar",
          "mal",
        );
        return;
      }
      vibrar("guardado");
      // Tras un gasto, cuánto queda en el sobre: el mismo texto del formulario de siempre.
      const queda =
        r.tipo === "gasto"
          ? sobreRemainingText((res as { sobre?: SobreRemaining }).sobre, formatMoney)
          : null;
      if (r.tipo === "gasto") window.dispatchEvent(new Event("ca:gasto-anotado"));
      if (r.tipo === "ingreso" && fuente && diaDePagoEnabled() && sePuedeRepartir(moneda)) {
        // En vez del aviso: la hoja de repartir arranca diciendo que el ingreso quedó registrado.
        const ingreso = {
          nombre: fuente.nombre,
          monto: r.carga.amount,
          moneda,
          fecha: r.carga.date,
        };
        setPorRepartir(ingreso);
        setRepartiendo(true);
      } else avisar(queda ?? avisoDeGuardado(r.tipo));
      cerrar();
      router.refresh();
    } catch {
      avisar("No se pudo guardar", "mal");
    } finally {
      setGuardando(false);
    }
  };

  // El recibo se elige acá y lo lee el Asesor, que es quien propone el movimiento con su tarjeta.
  const alElegirFoto = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = ev.target.files?.[0];
    ev.target.value = "";
    if (!archivo) return;
    dejarReciboPendiente(archivo);
    cerrar();
    router.push("/m/asesor");
  };

  const pildora = (que: Eleccion, texto: string, elegido: boolean, glifo?: React.ReactNode) => (
    <div className="mkv-dato" data-dato={que}>
      <span className="mk-lb" id={`${uid}-${que}`}>
        {NOMBRE_DEL_DATO[que]}
      </span>
      <button
        type="button"
        className="mk-pl"
        id={`${uid}-${que}-valor`}
        // «Sobre, Restaurantes»: el nombre del dato y lo elegido.
        aria-labelledby={`${uid}-${que} ${uid}-${que}-valor`}
        style={elegido && que !== "fecha" ? { borderColor: "var(--accent)" } : undefined}
        aria-haspopup="dialog"
        onClick={() => setEligiendo(que)}
        data-pildora={que}
      >
        {glifo}
        <span>{texto}</span>
      </button>
    </div>
  );

  const opciones: { id: string; texto: string; grupo?: string }[] =
    eligiendo === "sobre"
      ? (datos?.sobres ?? []).map((s) => ({ id: s.id, texto: s.nombre, grupo: s.grupo }))
      : eligiendo === "fecha"
        ? fechasParaElegir(hoy()).map((f) => ({ id: f.iso, texto: f.rotulo }))
        : eligiendo === "fuente"
          ? (datos?.fuentes ?? []).map((f) => ({ id: f.id, texto: f.nombre }))
          : eligiendo
            ? (datos?.cuentas ?? []).map((c) => ({ id: c.id, texto: c.nombre }))
            : [];
  const elegida =
    eligiendo === "sobre"
      ? e.sobreId
      : eligiendo === "fecha"
        ? e.fecha
        : eligiendo === "fuente"
          ? e.fuenteId
          : eligiendo === "cuenta"
            ? e.cuentaId
            : eligiendo === "desde"
              ? e.desdeId
              : e.haciaId;
  const elegir = (id: string) => {
    if (eligiendo === "sobre") cambiar({ sobreId: id });
    else if (eligiendo === "fecha") cambiar({ fecha: id });
    else if (eligiendo === "fuente") cambiar({ fuenteId: id });
    else if (eligiendo === "cuenta") cambiar({ cuentaId: id });
    else if (eligiendo === "desde") cambiar({ desdeId: id });
    else if (eligiendo === "hacia") cambiar({ haciaId: id });
    setEligiendo(null);
  };
  const grupos = [...new Set(opciones.map((o) => o.grupo ?? ""))];

  return (
    <>
      <HojaV2
        abierta={abierta && lista}
        titulo="Registrar un movimiento"
        // Con una elección abierta encima, Escape cierra esa y no la hoja entera.
        alCerrar={() => (eligiendo ? undefined : cerrar())}
        encabezado={
          <div className="mk-r" style={{ gap: 6 }} role="group" aria-label="Tipo de movimiento">
            {TIPOS.map((t) => (
              <button
                type="button"
                key={t.id}
                className={t.id === e.tipo ? "mk-pl mk-on" : "mk-pl"}
                aria-pressed={t.id === e.tipo}
                onClick={() => cambiar({ tipo: t.id as TipoDeRegistro })}
              >
                {t.nombre}
              </button>
            ))}
          </div>
        }
      >
        <div className="mk-big mk-c" style={{ padding: "2px 0" }} aria-live="polite" data-monto>
          <span className="mk-tm" style={{ fontSize: 26, marginRight: 2 }}>
            {currencySymbol(moneda)}
          </span>
          {montoALaVista(e.monto)}
        </div>

        <div
          className="mk-r"
          style={{ justifyContent: "center", alignItems: "flex-end", gap: 8 }}
          data-pildoras
        >
          {e.tipo === "gasto" ? (
            <>
              {pildora(
                "sobre",
                sobre?.nombre ?? "Elegí el sobre",
                Boolean(sobre),
                sobre ? (
                  <GlifoV2
                    className="mk-s mk-tp"
                    glifo={glifoDelMovimiento({
                      tipo: "gasto",
                      sinSobre: false,
                      vinculo: "none",
                      sobre: sobre.nombre,
                      icono: sobre.icono,
                    })}
                  />
                ) : undefined,
              )}
              {pildora("fecha", rotuloDeFecha(e.fecha, hoy()), true)}
              {pildora("cuenta", cuenta(e.cuentaId)?.nombre ?? "Sin cuenta", false)}
            </>
          ) : e.tipo === "ingreso" ? (
            <>
              {pildora("fuente", fuente?.nombre ?? "Elegí la fuente", Boolean(fuente))}
              {pildora("fecha", rotuloDeFecha(e.fecha, hoy()), true)}
            </>
          ) : (
            <>
              {pildora("desde", cuenta(e.desdeId)?.nombre ?? "Elegí la cuenta", Boolean(e.desdeId))}
              {pildora("fecha", rotuloDeFecha(e.fecha, hoy()), true)}
              {pildora("hacia", cuenta(e.haciaId)?.nombre ?? "Elegí la cuenta", Boolean(e.haciaId))}
            </>
          )}
        </div>

        {textoVista ? (
          <p
            className="mk-s mk-c mk-tm"
            style={{
              margin: "2px 0 0",
              ...(vistaPrevia && vistaPrevia.hasBudget && vistaPrevia.remaining < 0
                ? { color: "var(--warn)" }
                : {}),
            }}
            aria-live="polite"
            data-vista-sobre
          >
            {textoVista}
          </p>
        ) : null}

        <div className="mk-g2">
          <input
            ref={foto}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={alElegirFoto}
            aria-label="Foto del recibo"
          />
          <button
            type="button"
            className="mk-btn mk-sec"
            style={{ height: 44, fontSize: 14 }}
            onClick={() => foto.current?.click()}
          >
            <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="7" width="18" height="13" rx="3" />
              <circle cx="12" cy="13.5" r="3.5" />
              <path d="M8 7l1.5-3h5L16 7" />
            </svg>
            Escanear recibo
          </button>
          <Link
            className="mk-btn mk-sec"
            style={{ height: 44, fontSize: 14 }}
            href="/m/asesor?dictar=1"
            onClick={cerrar}
          >
            <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
            Dictar
          </Link>
        </div>

        <div className="mk-kp" role="group" aria-label="Teclado del monto">
          {TECLAS.map((t) => (
            <button
              type="button"
              key={t}
              aria-label={nombreDeTecla(t)}
              onClick={() => cambiar({ monto: teclear(e.monto, t) })}
            >
              {t}
            </button>
          ))}
        </div>

        <button type="button" className="mk-btn" onClick={guardar} disabled={guardando}>
          {guardando ? "Guardando…" : rotuloDeGuardar(e.tipo)}
        </button>

        <button
          type="button"
          className="mk-lk mkv-mas"
          onClick={() => {
            cerrar();
            alPedirMasOpciones();
          }}
        >
          Más opciones
        </button>
      </HojaV2>

      <HojaV2
        abierta={eligiendo !== null}
        titulo={eligiendo ? TITULO_DE_ELECCION[eligiendo] : "Elegir"}
        alCerrar={() => setEligiendo(null)}
      >
        {!datos && eligiendo !== "fecha" ? (
          <p className="mk-note">Cargando…</p>
        ) : opciones.length === 0 ? (
          <p className="mk-note">
            {eligiendo === "sobre"
              ? "Todavía no hay sobres. Armalos en Flujo · Gastos."
              : eligiendo === "fuente"
                ? "Todavía no hay fuentes de ingreso. Agregalas en Flujo · Ingresos."
                : "Todavía no hay cuentas registradas."}
          </p>
        ) : (
          grupos.map((g) => (
            <div className="mk-col" style={{ gap: 8 }} key={g}>
              {g ? <span className="mk-lb">{g}</span> : null}
              <div className="mk-r" style={{ flexWrap: "wrap" }}>
                {opciones
                  .filter((o) => (o.grupo ?? "") === g)
                  .map((o) => (
                    <button
                      type="button"
                      key={o.id}
                      className={o.id === elegida ? "mk-pl mk-on" : "mk-pl"}
                      aria-pressed={o.id === elegida}
                      onClick={() => elegir(o.id)}
                    >
                      {o.texto}
                    </button>
                  ))}
              </div>
            </div>
          ))
        )}
      </HojaV2>

      {porRepartir ? (
        <RepartirIngresoV2
          key={vez}
          ingreso={porRepartir}
          primerPaso="oferta"
          abierta={repartiendo}
          alCerrar={() => setRepartiendo(false)}
        />
      ) : null}
      {aviso}
    </>
  );
}
