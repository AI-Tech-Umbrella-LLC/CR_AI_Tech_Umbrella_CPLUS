"use client";

import "../../dia-de-pago-v2.css";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

// Rutas directas y no los barrels: componente de cliente, y los barrels re-exportan servicios.
import {
  registrarAportes,
  renglonesNuevos,
  type RenglonDelRegistro,
} from "@/lib/dia-de-pago/registro";
import {
  aportesARegistrar,
  equivale,
  estadoDelReparto,
  separarPorConversion,
  sugerirReparto,
  type Destino,
  type IngresoARepartir,
} from "@/lib/dia-de-pago/reparto";
import { sinRepetir } from "@/lib/alta-sin-repetir";
import { currencySymbol } from "@/lib/format";
import { addGoalContributionAction } from "@/modules/control/api/actions";

import { getAportesDelMesAction, getDatosDelRepartoAction } from "../../lib/dia-de-pago-acciones";
import type { DatosDelReparto } from "../../lib/dia-de-pago-datos";
import {
  COMO_SE_PROPONE,
  GRUPOS,
  SOBRE_EL_TIPO_DE_CAMBIO,
  detalleDelDestino,
  diaYMes,
  dinero,
  estadoEnPalabras,
  gruposALaVista,
  leerCampo,
  lineaDeLoQueQueda,
  loQueNoSeRegistra,
  montoEnElCampo,
  resultadoDelRegistro,
  rotuloDeRegistrar,
  rotuloDelCampo,
  rotuloDelIngreso,
  tiposDeCambio,
  yaAportado,
  type GrupoALaVista,
} from "../../lib/dia-de-pago-v2";
import { AyudaV2 } from "./ayuda-v2";
import { CifraQueRuedaV2 } from "./cifra-que-rueda-v2";
import { HojaV2 } from "./hoja-v2";

/** Más largo que «99.999.999» no entra holgado al lado del nombre: el campo baja a su propio renglón. */
const MONTO_CORTO = 10;

const ESPERA_ANTES_DE_COMPROBAR = 1500;

/** `oferta`: recién se guardó el ingreso, y la hoja pregunta si lo quiere repartir. */
export type PasoDelReparto = "oferta" | "montos" | "resumen" | "resultado";

const TITULO: Record<Exclude<PasoDelReparto, "resultado">, string> = {
  oferta: "Ingreso registrado",
  montos: "Repartir este ingreso",
  resumen: "Revisá antes de registrar",
};

/**
 * Día de pago (H-08): la hoja que decide adónde va un ingreso. Propone un reparto, deja ajustar cada
 * monto viendo cuánto queda, muestra qué se va a guardar y lo confirma una sola vez.
 *
 * Se guardan los aportes a fondos y metas, uno por uno, con `addGoalContributionAction` y en la
 * moneda de cada uno. Lo de los sobres es un plan y no se guarda: no hay dónde. Si algo falla a
 * medias, el final dice cómo quedó cada aporte y reintenta solo lo que falta (`registrarAportes`).
 *
 * Quien la monta le pone una `key` nueva cada vez que la abre: arranca siempre con datos frescos.
 */
export function RepartirIngresoV2({
  ingreso,
  abierta,
  alCerrar,
  primerPaso = "montos",
  datosIniciales = null,
}: {
  ingreso: IngresoARepartir;
  abierta: boolean;
  alCerrar: () => void;
  primerPaso?: "oferta" | "montos";
  /** Los datos ya resueltos, si quien la monta los tiene (así se revisa sin sesión). */
  datosIniciales?: DatosDelReparto | null;
}) {
  const router = useRouter();
  const uid = useId();
  const [paso, setPaso] = useState<PasoDelReparto>(primerPaso);
  const [datos, setDatos] = useState<DatosDelReparto | null>(datosIniciales);
  const [errorDeCarga, setErrorDeCarga] = useState(false);
  const [intento, setIntento] = useState(0);
  // Lo escrito en cada campo; mientras nadie toca nada, manda la sugerencia.
  const [textos, setTextos] = useState<Record<string, string> | null>(null);
  const [desplegados, setDesplegados] = useState<readonly string[]>([]);
  const [renglones, setRenglones] = useState<RenglonDelRegistro[]>([]);
  const [registrando, setRegistrando] = useState(false);
  const enCurso = useRef(false);

  // Nace cerrada y abre en el cuadro siguiente, para subir con su resorte (como la de registrar).
  const [lista, setLista] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setLista(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const pedir = paso !== "oferta" && !datos;
  useEffect(() => {
    if (!pedir) return;
    let vivo = true;
    getDatosDelRepartoAction()
      .catch(() => null)
      .then((d) => {
        if (!vivo) return;
        setDatos(d);
        setErrorDeCarga(d === null);
      });
    return () => {
      vivo = false;
    };
  }, [pedir, intento]);

  // Al cambiar de paso, el botón que se tocó desaparece: el foco va al título del paso nuevo.
  const titulo = useRef<HTMLHeadingElement>(null);
  const pasoVisto = useRef(paso);
  useEffect(() => {
    if (pasoVisto.current === paso) return;
    pasoVisto.current = paso;
    titulo.current?.focus({ preventScroll: true });
    titulo.current?.closest('[role="dialog"]')?.scrollTo({ top: 0 });
  }, [paso]);

  // Al reintentar con éxito, el paso es el mismo pero el botón ya no está: el foco vuelve al título.
  useEffect(() => {
    if (!registrando && paso === "resultado" && document.activeElement === document.body)
      titulo.current?.focus({ preventScroll: true });
  }, [registrando, paso]);

  const { repartibles, sinConversion } = useMemo(
    () => separarPorConversion(ingreso, datos?.destinos ?? [], datos?.tasas ?? {}),
    [ingreso, datos],
  );
  const tasas = useMemo(() => datos?.tasas ?? {}, [datos]);
  const sugeridos = useMemo(() => {
    const montos = sugerirReparto(ingreso, repartibles, tasas);
    return Object.fromEntries(repartibles.map((d) => [d.id, montoEnElCampo(montos[d.id])]));
  }, [ingreso, repartibles, tasas]);
  const escritos = textos ?? sugeridos;
  const lecturas = new Map(repartibles.map((d) => [d.id, leerCampo(escritos[d.id] ?? "")]));
  const montos = Object.fromEntries([...lecturas].map(([id, l]) => [id, l.monto]));
  const conError = repartibles.find((d) => lecturas.get(d.id)?.error);

  const grupos = useMemo(
    () => gruposALaVista(repartibles, ingreso, tasas),
    [repartibles, ingreso, tasas],
  );
  const estado = estadoDelReparto(ingreso, repartibles, montos, tasas);
  // Con un monto que no se entiende, la cuenta no vale: primero se dice cuál es.
  const linea = conError
    ? { texto: `Revisá el monto de ${conError.nombre}`, tono: "exceso" }
    : lineaDeLoQueQueda(estado, ingreso.moneda);
  const sinRegistrar = loQueNoSeRegistra(ingreso, repartibles, montos, tasas);
  const aportes = aportesARegistrar(repartibles, montos);
  // Solo las monedas a las que va algo: la tasa que se muestra es la que se usó.
  const cambios = tiposDeCambio(
    ingreso.moneda,
    repartibles.filter((d) => (montos[d.id] ?? 0) > 0),
    tasas,
  );
  const aportado = yaAportado(repartibles, ingreso.moneda, tasas);
  const sinCubrir = repartibles.every((d) => d.falta <= 0);

  const cerrar = useCallback(() => {
    // Con la ayuda abierta encima, Escape cierra esa y no la hoja; registrando, no se cierra.
    if (enCurso.current) return;
    const abiertas = [...document.querySelectorAll('[data-hoja-v2="abierta"]')];
    if (abiertas.at(-1) !== titulo.current?.closest("[data-hoja-v2]")) return;
    alCerrar();
  }, [alCerrar]);

  const registrar = async (lote: RenglonDelRegistro[]) => {
    if (enCurso.current || !datos) return;
    enCurso.current = true;
    setRegistrando(true);
    setRenglones(lote);
    try {
      const final = await registrarAportes(lote, {
        aportar: (a) =>
          // Con la guarda de repetidos (#1205): si el aporte ya parece estar, el renglón lo dice y
          // volver a registrar lo mismo es la respuesta.
          sinRepetir(addGoalContributionAction, {
            goalId: a.id,
            amount: a.monto,
            currency: a.moneda,
            contributionDate: datos.hoyISO,
          }),
        leerAportes: async () => {
          const leidos = await getAportesDelMesAction(datos.hoyISO);
          if (!leidos) throw new Error("sin lectura");
          return new Map(leidos);
        },
        esperar: () => new Promise((listo) => setTimeout(listo, ESPERA_ANTES_DE_COMPROBAR)),
        alCambiar: setRenglones,
      });
      setRenglones(final);
      setPaso("resultado");
      router.refresh();
    } finally {
      enCurso.current = false;
      setRegistrando(false);
    }
  };

  const resultado = resultadoDelRegistro(renglones);
  const rotulo =
    paso === "resultado"
      ? resultado.titulo
      : paso === "resumen" && aportes.length === 0
        ? "Tu plan para este ingreso"
        : TITULO[paso];
  // En el final la cifra es lo que quedó registrado, no el ingreso entero.
  const guardados = renglones.filter((r) => r.estado === "guardado");
  const cifra =
    paso === "resultado"
      ? estadoDelReparto(
          ingreso,
          repartibles,
          Object.fromEntries(guardados.map((r) => [r.id, r.monto])),
          tasas,
        ).asignado
      : ingreso.monto;
  // Lo que se anuncia. Una sola región, montada siempre: así un lector de pantalla oye cada cambio.
  const anuncio = registrando
    ? "Registrando los aportes"
    : paso === "resultado"
      ? resultado.texto
      : paso === "montos" && !errorDeCarga
        ? datos
          ? "Reparto listo para revisar"
          : "Cargando tus sobres, fondos y metas"
        : "";

  const escribir = (id: string, texto: string) => setTextos({ ...escritos, [id]: texto });
  const verOcultos = (g: GrupoALaVista) => {
    setDesplegados((v) => [...v, g.tipo]);
    // El botón se va: el foco pasa al primer campo que apareció.
    requestAnimationFrame(() => document.getElementById(`${uid}-${g.ocultos[0]?.id}`)?.focus());
  };

  const renglon = (d: Destino) => {
    const id = `${uid}-${d.id}`;
    const lectura = lecturas.get(d.id);
    const enIngreso =
      d.moneda !== ingreso.moneda && lectura && lectura.monto > 0
        ? equivale(lectura.monto, d.moneda, ingreso.moneda, tasas)
        : null;
    return (
      <div
        className="mkv-rep-renglon"
        key={d.id}
        data-destino={d.id}
        data-largo={(escritos[d.id] ?? "").length > MONTO_CORTO || undefined}
      >
        <label className="mkv-rep-nombre" htmlFor={id}>
          <b>{d.nombre}</b>
          <span className="mk-note" id={`${id}-detalle`}>
            {detalleDelDestino(d)}
          </span>
        </label>
        <div className="mkv-rep-campo">
          <span aria-hidden="true">{currencySymbol(d.moneda)}</span>
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="done"
            placeholder="0"
            aria-label={rotuloDelCampo(d)}
            aria-describedby={`${id}-detalle${lectura?.error ? ` ${id}-error` : enIngreso !== null ? ` ${id}-equivale` : ""}`}
            aria-invalid={lectura?.error ? true : undefined}
            value={escritos[d.id] ?? ""}
            onChange={(e) => escribir(d.id, e.target.value)}
            onBlur={() => {
              // Al salir queda escrito como se va a guardar; lo que no se entendió no se toca.
              if (lectura && !lectura.error) {
                const claro = montoEnElCampo(lectura.monto);
                if (claro !== (escritos[d.id] ?? "")) escribir(d.id, claro);
              }
            }}
          />
        </div>
        {lectura?.error ? (
          <span className="mk-note mkv-rep-error" id={`${id}-error`} role="alert">
            {lectura.error}
          </span>
        ) : enIngreso !== null ? (
          <span className="mk-note mkv-rep-equivale" id={`${id}-equivale`}>
            Equivale a {dinero(enIngreso, ingreso.moneda)}
          </span>
        ) : null}
      </div>
    );
  };

  const notaDeCambio =
    cambios.length > 0 ? (
      <span className="mk-lb" data-tipo-de-cambio>
        Tipo de cambio usado: {cambios.join(", ")}{" "}
        <AyudaV2 titulo="Sobre este tipo de cambio">{SOBRE_EL_TIPO_DE_CAMBIO}</AyudaV2>
      </span>
    ) : null;

  return (
    <HojaV2
      abierta={abierta && lista}
      titulo={rotulo}
      encabezado={
        <h2 className="mk-h3 mkv-rep-titulo" tabIndex={-1} ref={titulo}>
          {rotulo}
        </h2>
      }
      alCerrar={cerrar}
    >
      <div className="mk-col" style={{ gap: 6 }} data-paso={paso}>
        <span className="mk-lb">
          {paso === "resultado" ? "Aportado del ingreso " : ""}
          {rotuloDelIngreso(ingreso)}
        </span>
        <CifraQueRuedaV2 key={paso} texto={dinero(cifra, ingreso.moneda)} />
      </div>
      <span className="mkv-rep-oculto" role="status">
        {anuncio}
      </span>

      {paso === "oferta" ? (
        <>
          <p className="mk-note">Podés decidir cuánto va a tus sobres, fondos y metas.</p>
          <button type="button" className="mk-btn" onClick={() => setPaso("montos")}>
            Repartir este ingreso
          </button>
          <button type="button" className="mk-btn mk-sec" onClick={cerrar}>
            Ahora no
          </button>
        </>
      ) : null}

      {paso === "montos" && !datos ? (
        errorDeCarga ? (
          <>
            <p className="mk-note" role="alert">
              No pudimos cargar tus sobres, fondos y metas. Revisá la conexión y probá de nuevo.
            </p>
            <button
              type="button"
              className="mk-btn"
              onClick={() => {
                titulo.current?.focus({ preventScroll: true });
                setErrorDeCarga(false);
                setIntento((n) => n + 1);
              }}
            >
              Cargar de nuevo
            </button>
          </>
        ) : (
          <p className="mk-note">Cargando tus sobres, fondos y metas…</p>
        )
      ) : null}

      {paso === "montos" && repartibles.length === 0 && sinConversion.length > 0 ? (
        <p className="mk-note">
          No tenemos el tipo de cambio para repartir este ingreso. Probá de nuevo más tarde.
        </p>
      ) : null}

      {paso === "montos" && datos?.destinos.length === 0 ? (
        <>
          <p className="mk-note">
            Todavía no hay adónde repartirlo. Creá un fondo o ponele límite a tus sobres, y acá te
            proponemos cuánto va a cada uno.
          </p>
          <Link className="mk-btn" href="/m/fondos" onClick={cerrar}>
            Ir a tus fondos
          </Link>
          <Link className="mk-btn mk-sec" href="/m/gastos" onClick={cerrar}>
            Ir a tus sobres
          </Link>
        </>
      ) : null}

      {paso === "montos" && datos && repartibles.length > 0 ? (
        <>
          <div className="mk-r mk-sp">
            <span className="mk-lb">
              {textos ? "Tu reparto" : sinCubrir ? "Elegí adónde va" : "Te proponemos este reparto"}{" "}
              <AyudaV2 titulo="Cómo lo proponemos">{COMO_SE_PROPONE}</AyudaV2>
            </span>
            {textos ? (
              <button
                type="button"
                className="mk-pl"
                onClick={() => {
                  titulo.current?.focus({ preventScroll: true });
                  setTextos(null);
                }}
              >
                Volver a la propuesta
              </button>
            ) : null}
          </div>

          {aportado ? <p className="mk-note">{aportado}</p> : null}

          {grupos.map((g) => {
            const todo = desplegados.includes(g.tipo);
            const { titulo: nombre, nota, alDia } = GRUPOS[g.tipo];
            // Lo que va a los que no se ven: sin esto, el total del grupo no cuadra con la lista.
            const enOcultos = g.ocultos.reduce(
              (s, d) => s + (equivale(montos[d.id] ?? 0, d.moneda, ingreso.moneda, tasas) ?? 0),
              0,
            );
            return (
              <div
                className="mkv-rep-grupo"
                role="group"
                aria-labelledby={`${uid}-${g.tipo}`}
                aria-describedby={nota ? `${uid}-${g.tipo}-nota` : undefined}
                key={g.tipo}
                data-grupo={g.tipo}
              >
                <div className="mk-r mk-sp">
                  <h3 className="mk-h2" id={`${uid}-${g.tipo}`}>
                    {nombre}
                  </h3>
                  <span className="mk-num">{dinero(estado.porGrupo[g.tipo], ingreso.moneda)}</span>
                </div>
                {nota ? (
                  <span className="mk-note" id={`${uid}-${g.tipo}-nota`}>
                    {nota}
                  </span>
                ) : null}
                {g.visibles.length === 0 ? <span className="mk-note">{alDia}</span> : null}
                {g.visibles.map(renglon)}
                {todo ? g.ocultos.map(renglon) : null}
                {g.verMas && !todo ? (
                  <button type="button" className="mk-pl" onClick={() => verOcultos(g)}>
                    {g.verMas}
                    {enOcultos > 0 ? `, con ${dinero(enOcultos, ingreso.moneda)}` : ""}
                  </button>
                ) : null}
              </div>
            );
          })}

          {notaDeCambio}
          {sinConversion.length > 0 ? (
            <p className="mk-note">
              No tenemos tipo de cambio para {sinConversion.map((d) => d.nombre).join(", ")}: no
              entran en este reparto.
            </p>
          ) : null}

          <div className="mkv-rep-pie">
            <div
              className="mkv-rep-queda"
              data-tono={linea.tono}
              id={`${uid}-queda`}
              role="status"
              data-queda
            >
              {linea.tono === "exceso" ? (
                <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 8v5M12 16.5v.5" />
                  <circle cx="12" cy="12" r="9" />
                </svg>
              ) : null}
              {linea.texto}
            </div>
            <button
              type="button"
              className="mk-btn"
              disabled={estado.exceso > 0 || conError !== undefined}
              aria-describedby={`${uid}-queda`}
              onClick={() => setPaso("resumen")}
            >
              Revisar el reparto
            </button>
          </div>
        </>
      ) : null}

      {paso === "resumen" ? (
        <>
          {aportes.length > 0 ? (
            <div className="mkv-rep-grupo" data-se-registra>
              <h3 className="mk-h2">
                Se registra con fecha {diaYMes(datos?.hoyISO ?? ingreso.fecha)}
              </h3>
              <ul className="mkv-rep-lista" role="list">
                {aportes.map((a) => (
                  <li className="mkv-rep-fila" key={a.id}>
                    <span>Aporte a {a.nombre}</span>
                    <span className="mk-num">{dinero(a.monto, a.moneda)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {sinRegistrar.length > 0 ? (
            <div className="mkv-rep-grupo" data-no-se-registra>
              <h3 className="mk-h2">No se registra</h3>
              <ul className="mkv-rep-lista" role="list">
                {sinRegistrar.map((x) => (
                  <li className="mkv-rep-fila" key={x.clave}>
                    <span>{x.texto}</span>
                    <span className="mk-num">{x.monto}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="mk-note">
            {aportes.length > 0
              ? "Es un registro en la app: la plata no se mueve de tus cuentas."
              : "No hay aportes a fondos ni a metas, así que no se registra nada."}
          </p>
          {notaDeCambio}
          <button
            type="button"
            className="mk-btn"
            disabled={registrando}
            aria-busy={registrando || undefined}
            onClick={() => (aportes.length > 0 ? registrar(renglonesNuevos(aportes)) : cerrar())}
          >
            {registrando
              ? "Registrando…"
              : aportes.length > 0
                ? rotuloDeRegistrar(aportes.length)
                : "Cerrar"}
          </button>
          <button
            type="button"
            className="mk-btn mk-sec"
            disabled={registrando}
            onClick={() => setPaso("montos")}
          >
            Cambiar los montos
          </button>
        </>
      ) : null}

      {paso === "resultado" ? (
        <>
          <p className="mk-note">{resultado.texto}</p>
          <ul className="mkv-rep-lista" role="list" data-resultado>
            {renglones.map((r) => (
              <li className="mkv-rep-fila" key={r.id} data-estado={r.estado}>
                <span className="mk-col" style={{ gap: 2 }}>
                  <b>{r.nombre}</b>
                  {resultado.completo ? null : (
                    <span className="mk-note">{estadoEnPalabras(r)}</span>
                  )}
                </span>
                <span className="mk-num">{dinero(r.monto, r.moneda)}</span>
              </li>
            ))}
          </ul>
          {resultado.completo ? null : (
            <button
              type="button"
              className="mk-btn"
              disabled={registrando}
              aria-busy={registrando || undefined}
              onClick={() => registrar(renglones)}
            >
              {registrando ? "Registrando…" : "Reintentar lo que falta"}
            </button>
          )}
          <button
            type="button"
            className={resultado.completo ? "mk-btn" : "mk-btn mk-sec"}
            disabled={registrando}
            onClick={cerrar}
          >
            {resultado.completo ? "Listo" : "Cerrar"}
          </button>
        </>
      ) : null}
    </HojaV2>
  );
}
