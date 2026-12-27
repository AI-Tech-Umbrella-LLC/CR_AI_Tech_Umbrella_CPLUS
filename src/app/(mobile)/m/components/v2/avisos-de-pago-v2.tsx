"use client";

/**
 * Avisos de pago en la app de Android: la explicación, el permiso, las apps y el estado.
 *
 * El paso lo dice siempre el teléfono (`pasoDeAvisos`): acá no hay un «ya aceptó» guardado, así que
 * salir de la explicación sin tocar «Aceptar» deja todo como estaba. Fuera de la app de Android, o
 * en un binario sin el plugin, no pinta nada y vuelve a Cuenta.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  capacitorAvisosAndroid,
  type AppDelTelefono,
  type EstadoAvisosAndroid,
} from "@/lib/capacitor/native";
import {
  emitirLlaveAvisosAction,
  revocarLlaveAvisosAction,
} from "@/modules/account/api/avisos-android-actions";

import {
  EXPLICACION,
  NOMBRE,
  PERMISO,
  appsALaVista,
  gruposDeApps,
  pasoDeAvisos,
  notasDeAvisos,
  rotuloDeEncender,
  situacionDeAvisos,
  type SituacionAvisos,
} from "../../lib/avisos-de-pago";
import { useAvisoV2 } from "./hoja-v2";
import { PantallaV2 } from "./pantalla-v2";

const CUENTA = "/m/perfil";
const NO_SE_PUDO = "No pudimos hacer el cambio. Revisá la conexión y probá de nuevo.";

export function AvisosDePagoV2({ userId, planIncluye }: { userId: string; planIncluye: boolean }) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [pendiente, empezar] = useTransition();
  const [estado, setEstado] = useState<EstadoAvisosAndroid | null>(null);
  const [cambiandoApps, setCambiandoApps] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);

  const leer = useCallback(async () => {
    const plugin = capacitorAvisosAndroid();
    if (!plugin) return router.replace(CUENTA);
    try {
      setEstado(await plugin.estado());
    } catch {
      router.replace(CUENTA);
    }
  }, [router]);

  // Al volver de los ajustes del sistema, el permiso pudo cambiar.
  useEffect(() => {
    void leer();
    const alVolver = () => {
      if (document.visibilityState === "visible") void leer();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [leer]);

  const paso = estado ? pasoDeAvisos(estado) : null;
  const vista = paso === "encendido" && cambiandoApps ? "apps" : paso;

  // Cada paso, y cada cambio de situación, reemplaza lo que había: el foco va al título nuevo, para
  // que se anuncie y no se pierda con el botón que se fue.
  const situacion =
    estado && (vista === "encendido" || vista === "desconectado")
      ? situacionDeAvisos(estado, planIncluye, Date.now())
      : null;
  const aLaVista = situacion ? `${vista}: ${situacion.titulo}` : vista;
  const anterior = useRef(aLaVista);
  useEffect(() => {
    if (anterior.current && aLaVista !== anterior.current) titulo.current?.focus();
    anterior.current = aLaVista;
  }, [aLaVista]);

  if (!estado || !vista) return null;
  const plugin = capacitorAvisosAndroid();
  if (!plugin) return null;

  /** Una acción a la vez; si falla, se dice y se vuelve a leer cómo quedó el teléfono. */
  const hacer = (accion: () => Promise<void>) =>
    empezar(async () => {
      try {
        await accion();
      } catch {
        avisar(NO_SE_PUDO, "mal");
        titulo.current?.focus();
      }
      await leer();
    });

  const abrirAjustes = () => hacer(() => plugin.abrirAcceso());

  const encender = (apps: string[]) =>
    hacer(async () => {
      const llaveAnterior = estado.llaveId;
      await plugin.guardarApps({ apps });
      const res = await emitirLlaveAvisosAction();
      if (!res.ok) {
        avisar(res.motivo === "sin-plan" ? "Tu plan no incluye esta función" : NO_SE_PUDO, "mal");
        return;
      }
      try {
        await plugin.encender({ llave: res.llave, llaveId: res.llaveId });
      } catch (err) {
        // Sin guardarla en el teléfono, la llave no sirve: no queda viva en el servidor.
        await revocarLlaveAvisosAction(res.llaveId);
        throw err;
      }
      if (llaveAnterior) await revocarLlaveAvisosAction(llaveAnterior);
      avisar("Ya leemos las apps que elegiste");
    });

  const guardarApps = (apps: string[]) =>
    hacer(async () => {
      await plugin.guardarApps({ apps });
      setCambiandoApps(false);
      avisar("Apps guardadas");
    });

  /** Primero se borra del teléfono, que funciona sin red; después se revoca su llave. */
  const soltar = async () => {
    await plugin.apagar();
    if (estado.llaveId) await revocarLlaveAvisosAction(estado.llaveId).catch(() => null);
  };

  const apagar = () =>
    hacer(async () => {
      await soltar();
      avisar("Dejamos de leer tus notificaciones");
    });

  /** «Ahora no» después de aceptar: se borra la aceptación y vuelve a Cuenta. */
  const dejarlo = () =>
    hacer(async () => {
      await soltar();
      router.push(CUENTA);
    });

  return (
    <PantallaV2
      ojo="Cuenta"
      titulo={NOMBRE}
      cabecera={
        <div className="mk-r" style={{ gap: 12 }}>
          <Link className="mk-ib" href={CUENTA} aria-label="Volver a Cuenta">
            <svg className="mk-ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </Link>
          <h1 className="mk-ey" style={{ margin: 0 }}>
            {NOMBRE}
          </h1>
        </div>
      }
    >
      <div style={{ display: "contents" }} data-avisos-de-pago={vista} aria-busy={pendiente}>
        {vista === "no-compatible" ? (
          <p className="mk-sub">
            Este teléfono no permite que otra app lea las notificaciones. Podés anotar tus pagos a
            mano o con los correos de tu banco.
          </p>
        ) : null}

        {vista === "explicacion" ? (
          <>
            <h2 className="mk-h3" ref={titulo} tabIndex={-1}>
              {EXPLICACION.titulo}
            </h2>
            {!planIncluye ? (
              <p className="mk-sub">
                Tu plan no incluye esta función.{" "}
                <Link className="mk-lk mkv-subrayado" href="/m/perfil?administrar=1">
                  Ver mi plan
                </Link>
              </p>
            ) : (
              <>
                <p className="mk-sub">{EXPLICACION.resumen}</p>
                <div className="mk-card">
                  {EXPLICACION.puntos.map((p) => (
                    <div className="mk-col" style={{ gap: 4 }} key={p.titulo}>
                      <h3 className="mk-sub mkv-punto">{p.titulo}</h3>
                      <p className="mk-sub">{p.texto}</p>
                    </div>
                  ))}
                  <Link className="mk-lk mkv-enlace" href="/privacidad">
                    Política de privacidad
                  </Link>
                </div>
                {/* Los dos con la misma cara y el mismo tamaño: ninguno empuja (Google Play). */}
                <div className="mk-col" style={{ gap: 10 }}>
                  <button
                    type="button"
                    className="mk-btn mk-sec"
                    disabled={pendiente}
                    onClick={() =>
                      hacer(async () => {
                        await plugin.aceptar({ cuenta: userId });
                      })
                    }
                  >
                    {EXPLICACION.aceptar}
                  </button>
                  <button
                    type="button"
                    className="mk-btn mk-sec"
                    disabled={pendiente}
                    onClick={() => router.push(CUENTA)}
                  >
                    {EXPLICACION.ahoraNo}
                  </button>
                </div>
              </>
            )}
            {estado.acceso ? (
              <div className="mk-col" style={{ gap: 0 }}>
                <p className="mk-sub">{PERMISO.sigueDado}</p>
                <button
                  type="button"
                  className="mk-lk mkv-enlace"
                  disabled={pendiente}
                  onClick={abrirAjustes}
                >
                  {PERMISO.boton}
                </button>
              </div>
            ) : null}
          </>
        ) : null}

        {vista === "permiso" ? (
          <>
            <h2 className="mk-h3" ref={titulo} tabIndex={-1}>
              {PERMISO.titulo}
            </h2>
            <p className="mk-sub">{PERMISO.texto}</p>
            <p className="mk-sub">{PERMISO.aviso}</p>
            <button type="button" className="mk-btn" disabled={pendiente} onClick={abrirAjustes}>
              {PERMISO.boton}
            </button>
            <button type="button" className="mk-btn mk-sec" disabled={pendiente} onClick={dejarlo}>
              {EXPLICACION.ahoraNo}
            </button>
            <details className="mk-card mkv-plegable">
              <summary>
                {PERMISO.trabado}
                <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </summary>
              <p className="mk-sub" style={{ paddingBottom: 10 }}>
                {PERMISO.trabadoTexto}
              </p>
            </details>
          </>
        ) : null}

        {vista === "apps" ? (
          <ElegirApps
            pedirApps={async () => (await plugin.apps()).apps}
            iniciales={estado.apps}
            encendido={estado.encendido}
            pendiente={pendiente}
            tituloRef={titulo}
            alGuardar={estado.encendido ? guardarApps : encender}
            alSalir={estado.encendido ? () => setCambiandoApps(false) : dejarlo}
          />
        ) : null}

        {situacion ? (
          <Estado
            estado={estado}
            situacion={situacion}
            pendiente={pendiente}
            tituloRef={titulo}
            alAbrirAjustes={abrirAjustes}
            alReconectar={() => encender(estado.apps)}
            alCambiarApps={() => setCambiandoApps(true)}
            alApagar={apagar}
          />
        ) : null}
      </div>
      {aviso}
    </PantallaV2>
  );
}

type RefDeTitulo = React.RefObject<HTMLHeadingElement | null>;

function Estado({
  estado,
  situacion: s,
  pendiente,
  tituloRef,
  alAbrirAjustes,
  alReconectar,
  alCambiarApps,
  alApagar,
}: {
  estado: EstadoAvisosAndroid;
  situacion: SituacionAvisos;
  pendiente: boolean;
  tituloRef: RefDeTitulo;
  alAbrirAjustes: () => void;
  alReconectar: () => void;
  alCambiarApps: () => void;
  alApagar: () => void;
}) {
  const bien = s.tono === "bien";
  return (
    <>
      <div className="mk-card" data-situacion={s.tono}>
        <div className="mk-r" style={{ gap: 10, alignItems: "flex-start" }}>
          <svg
            className={bien ? "mk-ic mk-tp" : "mk-ic mk-tw"}
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d={bien ? "M5 12l5 5 9-10" : "M12 7v6M12 16.5v.5"} />
          </svg>
          <h2 className="mk-h3" ref={tituloRef} tabIndex={-1}>
            {s.titulo}
          </h2>
        </div>
        <p className="mk-sub">{s.texto}</p>
        {notasDeAvisos(estado, Date.now()).map((nota) => (
          <p className="mk-sub" key={nota}>
            {nota}
          </p>
        ))}
        {s.accion === "abrir-ajustes" ? (
          <button type="button" className="mk-btn" disabled={pendiente} onClick={alAbrirAjustes}>
            {PERMISO.boton}
          </button>
        ) : null}
        {s.accion === "reconectar" ? (
          <button type="button" className="mk-btn" disabled={pendiente} onClick={alReconectar}>
            Volver a conectar
          </button>
        ) : null}
        {s.accion === "ver-plan" ? (
          <Link className="mk-btn" href="/m/perfil?administrar=1">
            Ver mi plan
          </Link>
        ) : null}
      </div>

      {estado.encendido ? (
        <div className="mk-card" style={{ padding: "0 16px" }}>
          <div className="mk-rows">
            <button type="button" className="mk-row" disabled={pendiente} onClick={alCambiarApps}>
              <div className="mk-t">
                <b>Apps que leemos</b>
              </div>
              <span className="mk-sub">{appsALaVista(estado.apps.length)}</span>
              <svg className="mk-ic mk-s mk-tm" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
          </div>
        </div>
      ) : null}

      <button type="button" className="mk-btn mk-sec" disabled={pendiente} onClick={alApagar}>
        {estado.encendido ? "Dejar de leer notificaciones" : "Quitar de este teléfono"}
      </button>
      <div className="mk-col" style={{ gap: 0 }}>
        <p className="mk-sub">
          {estado.encendido
            ? "Se borran de este teléfono la lista de apps y los avisos que faltaba mandar. Tus gastos quedan en tu cuenta. El permiso se quita en los ajustes de Android."
            : "Se borra la lista de apps que elegiste. Tus gastos quedan en tu cuenta."}
        </p>
        {estado.acceso ? (
          <button
            type="button"
            className="mk-lk mkv-enlace"
            disabled={pendiente}
            onClick={alAbrirAjustes}
          >
            {PERMISO.boton}
          </button>
        ) : null}
      </div>
    </>
  );
}

function ElegirApps({
  pedirApps,
  iniciales,
  encendido,
  pendiente,
  tituloRef,
  alGuardar,
  alSalir,
}: {
  pedirApps: () => Promise<AppDelTelefono[]>;
  iniciales: string[];
  encendido: boolean;
  pendiente: boolean;
  tituloRef: RefDeTitulo;
  alGuardar: (apps: string[]) => void;
  alSalir: () => void;
}) {
  const [apps, setApps] = useState<AppDelTelefono[] | null>(null);
  const [fallo, setFallo] = useState(false);
  const [texto, setTexto] = useState("");
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(() => new Set(iniciales));

  const pedir = useRef(pedirApps);
  const cargar = useCallback(() => {
    setFallo(false);
    pedir
      .current()
      .then(setApps)
      .catch(() => setFallo(true));
  }, []);
  useEffect(cargar, [cargar]);

  const grupos = useMemo(() => gruposDeApps(apps ?? [], texto), [apps, texto]);
  // Una app elegida que ya se desinstaló no se cuenta ni se vuelve a guardar.
  const elegidas = (apps ?? []).filter((a) => marcadas.has(a.id)).map((a) => a.id);

  const encontradas = grupos.reduce((n, g) => n + g.apps.length, 0);

  const marcar = (id: string, si: boolean) =>
    setMarcadas((antes) => {
      const nuevas = new Set(antes);
      if (si) nuevas.add(id);
      else nuevas.delete(id);
      return nuevas;
    });

  return (
    <>
      <h2 className="mk-h3" ref={tituloRef} tabIndex={-1}>
        Elegí de cuáles apps leer
      </h2>
      <p className="mk-sub">
        Marcá las que te avisan cuando pagás. La lista de tus apps no sale del teléfono.
      </p>
      {fallo ? (
        <div className="mk-card" role="alert">
          <p className="mk-sub">No pudimos leer la lista de apps.</p>
          <button
            type="button"
            className="mk-btn mk-sec"
            onClick={() => {
              tituloRef.current?.focus();
              cargar();
            }}
          >
            Volver a cargar la lista
          </button>
        </div>
      ) : null}

      <label className="mk-fld">
        Buscar una app
        <input
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
      </label>

      {/* Siempre montado: un lector de pantalla no anuncia una región que nace ya con texto. */}
      <p className="mk-sub" role="status" hidden={!fallo && apps !== null && !texto}>
        {fallo
          ? ""
          : apps === null
            ? "Buscando tus apps…"
            : !texto
              ? ""
              : encontradas === 0
                ? "No encontramos ninguna app con ese nombre."
                : `Encontramos ${appsALaVista(encontradas)}.`}
      </p>

      {grupos.map((g) =>
        g.id === "sugeridas" ? (
          <fieldset className="mkv-grupo-apps" key={g.id} data-grupo={g.id}>
            <legend className="mk-sub mkv-punto">{g.titulo}</legend>
            <div className="mk-card" style={{ padding: "0 16px" }}>
              <Filas apps={g.apps} marcadas={marcadas} alMarcar={marcar} />
            </div>
          </fieldset>
        ) : (
          // Plegadas: son decenas, y lo que casi todos buscan ya está arriba. Al buscar se abren.
          <details
            className="mk-card mkv-plegable"
            key={`${g.id}-${texto ? "busca" : "lista"}`}
            data-grupo={g.id}
            open={
              texto !== "" || grupos.length === 1 || g.apps.some((a) => iniciales.includes(a.id))
            }
          >
            <summary>
              {g.titulo}
              <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </summary>
            <div role="group" aria-label={g.titulo} aria-describedby={`nota-${g.id}`}>
              <p className="mk-sub" id={`nota-${g.id}`}>
                {g.nota}
              </p>
              <Filas apps={g.apps} marcadas={marcadas} alMarcar={marcar} />
            </div>
          </details>
        ),
      )}

      {elegidas.length === 0 ? (
        <p className="mk-sub" id="falta-elegir">
          Elegí al menos una app para continuar.
        </p>
      ) : null}
      <button
        type="button"
        className="mk-btn"
        disabled={pendiente || elegidas.length === 0}
        aria-describedby={elegidas.length === 0 ? "falta-elegir" : undefined}
        onClick={() => alGuardar(elegidas)}
      >
        {encendido ? "Guardar apps" : rotuloDeEncender(elegidas.length)}
      </button>
      <button type="button" className="mk-btn mk-sec" disabled={pendiente} onClick={alSalir}>
        {encendido ? "Cancelar" : EXPLICACION.ahoraNo}
      </button>
    </>
  );
}

function Filas({
  apps,
  marcadas,
  alMarcar,
}: {
  apps: AppDelTelefono[];
  marcadas: ReadonlySet<string>;
  alMarcar: (id: string, si: boolean) => void;
}) {
  return (
    <div className="mk-rows">
      {apps.map((a) => (
        <label className="mk-row mkv-app" key={a.id}>
          <span className="mk-t">
            <b>{a.nombre}</b>
          </span>
          <input
            type="checkbox"
            checked={marcadas.has(a.id)}
            onChange={(e) => alMarcar(a.id, e.target.checked)}
          />
        </label>
      ))}
    </div>
  );
}
