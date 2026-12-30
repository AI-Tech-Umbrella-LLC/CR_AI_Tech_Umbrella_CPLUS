"use client";

import { useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { capacitorPlatform } from "@/lib/capacitor/native";
import {
  activarPush,
  cuentaDelArmazonActual,
  desactivarPush,
  estadoDelTelefono,
  pushDisponible,
} from "@/lib/capacitor/push";
import { currencySymbol } from "@/lib/format";
import {
  exportHouseholdDataAction,
  updateCurrencyAction,
  updateNotificationPrefAction,
} from "@/modules/account/api/actions";
import { downloadBase64Xlsx } from "@/modules/account/components/download-xlsx";
import { CURRENCIES } from "@/modules/personal-profile/constants";

import { disableAppLock, enableAppLock, isAppLockEnabled, isNativeApp } from "../../lib/app-lock";
import {
  APARIENCIAS,
  ATRIBUTO,
  AVISOS,
  AVISO_DEL_TELEFONO,
  PREFERENCIA,
  aparienciaALaVista,
  monedaALaVista,
  rotuloDeBiometria,
  type Apariencia,
} from "../../lib/cuenta-v2";
import { CerrarSesionForm } from "../cerrar-sesion-form";
import { rutaDeSeccion } from "../../lib/cuenta-secciones";
import { useThemeMode } from "../use-theme-mode";
import { FilaConInterruptor } from "./fila-con-interruptor-v2";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

/** Se descarga solo cuando se pinta, y solo se pinta con la bandera de push prendida. */
const AvisoDeGastosV2 = dynamic(() =>
  import("./aviso-de-gastos-v2").then((m) => m.AvisoDeGastosV2),
);

/** La flecha de una fila que abre algo, como en el mockup. */
function Flecha() {
  return (
    <svg className="mk-ic mk-s mk-tm" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/** Una fila que abre una elección: el nombre, lo elegido y la flecha. */
function FilaQueAbre({
  nombre,
  valor,
  alTocar,
}: {
  nombre: string;
  valor?: string;
  alTocar: () => void;
}) {
  return (
    <button type="button" className="mk-row" aria-haspopup="dialog" onClick={alTocar}>
      <div className="mk-t">
        <b>{nombre}</b>
      </div>
      {valor ? <span className="mk-sub">{valor}</span> : null}
      <Flecha />
    </button>
  );
}

/** Las opciones de una elección, como píldoras: la elegida va marcada. */
function Opciones({
  opciones,
  elegida,
  quieto,
  alElegir,
}: {
  opciones: { id: string; nombre: string }[];
  /** `null` mientras no se sabe cuál es: ninguna va marcada. */
  elegida: string | null;
  quieto?: boolean;
  alElegir: (id: string) => void;
}) {
  return (
    <div className="mk-r" style={{ flexWrap: "wrap" }}>
      {opciones.map((o) => (
        <button
          type="button"
          key={o.id}
          className={o.id === elegida ? "mk-pl mk-on" : "mk-pl"}
          aria-pressed={o.id === elegida}
          disabled={quieto}
          onClick={() => alElegir(o.id)}
        >
          {o.nombre}
        </button>
      ))}
    </div>
  );
}

function guardarEnElTelefono(clave: string, prendido: boolean) {
  try {
    if (prendido) localStorage.setItem(clave, "1");
    else localStorage.removeItem(clave);
  } catch {
    /* sin almacenamiento: la preferencia dura lo que dure la pantalla */
  }
}

/** El atributo de `<html>` que dice si algo está prendido, siguiéndolo si cambia. */
function useAtributo(nombre: string, inicial = false): boolean {
  const [prendido, setPrendido] = useState(inicial);
  useEffect(() => {
    const html = document.documentElement;
    const leer = () => setPrendido(html.hasAttribute(nombre));
    leer();
    const observador = new MutationObserver(leer);
    observador.observe(html, { attributes: true, attributeFilter: [nombre] });
    return () => observador.disconnect();
  }, [nombre]);
  return prendido;
}

/** Prende o apaga una preferencia de la app: la marca en `<html>` y lo guardado en el teléfono. */
function cambiarPreferencia(atributo: string, clave: string, prendido: boolean) {
  document.documentElement.toggleAttribute(atributo, prendido);
  guardarEnElTelefono(clave, prendido);
}

/** General: la moneda principal y su elección. */
export function MonedaDeCuentaV2({ moneda }: { moneda: string }) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [abierta, setAbierta] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const elegirMoneda = async (codigo: string) => {
    if (codigo === moneda) return setAbierta(false);
    setGuardando(true);
    try {
      const res = await updateCurrencyAction(codigo);
      if (!res.ok) return avisar(res.message ?? "No se pudo cambiar la moneda", "mal");
      avisar("Moneda actualizada");
      setAbierta(false);
      router.refresh();
    } catch {
      avisar("No se pudo cambiar la moneda", "mal");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <>
      <FilaQueAbre
        nombre="Moneda principal"
        valor={monedaALaVista(moneda, currencySymbol(moneda))}
        alTocar={() => setAbierta(true)}
      />
      <HojaV2 abierta={abierta} titulo="Moneda principal" alCerrar={() => setAbierta(false)}>
        <Opciones
          opciones={CURRENCIES.map((c) => ({
            id: c.value,
            nombre: monedaALaVista(c.value, currencySymbol(c.value)),
          }))}
          elegida={moneda}
          quieto={guardando}
          alElegir={(codigo) => void elegirMoneda(codigo)}
        />
        <p className="mk-note">Es la moneda en la que ves tus totales y registrás tus gastos.</p>
      </HojaV2>
      {aviso}
    </>
  );
}

/**
 * Apariencia y accesibilidad: el tema, reducir el movimiento y la transparencia, ocultar los
 * montos al abrir y las insignias de la barra.
 */
export function AparienciaDeCuentaV2() {
  const { mode, setMode } = useThemeMode();
  const [abierta, setAbierta] = useState(false);
  const reducir = useAtributo(ATRIBUTO.reducirMovimiento);
  const vidrioPropio = useAtributo(ATRIBUTO.reducirTransparencia);
  // Si el iPhone ya lo pide en Accesibilidad, manda el sistema: se ve prendido y quieto.
  const vidrioDelSistema = useAtributo(ATRIBUTO.sistemaSinTransparencia);
  const sinInsignias = useAtributo(ATRIBUTO.sinInsignias);
  const [ocultar, setOcultar] = useState(false);

  useEffect(() => {
    try {
      setOcultar(localStorage.getItem(PREFERENCIA.ocultarMontos) === "1");
    } catch {
      /* sin almacenamiento: queda apagado */
    }
  }, []);

  const cambiarOcultar = (prendido: boolean) => {
    setOcultar(prendido);
    guardarEnElTelefono(PREFERENCIA.ocultarMontos, prendido);
  };

  return (
    <>
      <div className="mk-rows">
        <FilaQueAbre
          nombre="Apariencia"
          valor={aparienciaALaVista(mode)}
          alTocar={() => setAbierta(true)}
        />
        <FilaConInterruptor
          nombre="Reducir movimiento"
          nota="Sin animaciones ni rebotes"
          prendido={reducir}
          alCambiar={(p) =>
            cambiarPreferencia(ATRIBUTO.reducirMovimiento, PREFERENCIA.reducirMovimiento, p)
          }
        />
        <FilaConInterruptor
          nombre="Reducir transparencia"
          nota={
            vidrioDelSistema
              ? "Lo pide el iPhone en Accesibilidad"
              : "Fondos sólidos en vez de vidrio"
          }
          prendido={vidrioPropio || vidrioDelSistema}
          quieto={vidrioDelSistema}
          alCambiar={(p) =>
            cambiarPreferencia(ATRIBUTO.reducirTransparencia, PREFERENCIA.reducirTransparencia, p)
          }
        />
        <FilaConInterruptor
          nombre="Ocultar montos al abrir"
          prendido={ocultar}
          alCambiar={cambiarOcultar}
        />
        <FilaConInterruptor
          nombre="Insignias en la barra"
          nota="Solo lo que pide una acción"
          prendido={!sinInsignias}
          alCambiar={(p) => cambiarPreferencia(ATRIBUTO.sinInsignias, PREFERENCIA.sinInsignias, !p)}
        />
      </div>

      <HojaV2 abierta={abierta} titulo="Apariencia" alCerrar={() => setAbierta(false)}>
        <Opciones
          opciones={APARIENCIAS.map((a) => ({ id: a.id, nombre: a.nombre }))}
          elegida={mode}
          alElegir={(id) => {
            setMode(id as Apariencia);
            setAbierta(false);
          }}
        />
      </HojaV2>
    </>
  );
}

/** Seguridad: pedir la biometría al abrir. Es de la app del teléfono. */
export function CandadoDeCuentaV2() {
  const [aviso, avisar] = useAvisoV2();
  const [guardando, setGuardando] = useState(false);
  // En un navegador no hay biometría que pedir: la fila está, apagada y quieta.
  const [candado, setCandado] = useState<{
    enLaApp: boolean;
    plataforma: "ios" | "android" | null;
    prendido: boolean;
  }>({ enLaApp: false, plataforma: null, prendido: false });

  useEffect(() => {
    if (!isNativeApp()) return;
    const plataforma = capacitorPlatform();
    setCandado((c) => ({
      ...c,
      enLaApp: true,
      plataforma: plataforma === "web" ? null : plataforma,
    }));
    void isAppLockEnabled().then((prendido) => setCandado((c) => ({ ...c, prendido })));
  }, []);

  const cambiarCandado = async (prendido: boolean) => {
    if (guardando) return;
    setGuardando(true);
    try {
      const res = prendido ? await enableAppLock() : await disableAppLock();
      if (!res.ok) return avisar(res.message ?? "No se pudo cambiar el candado", "mal");
      setCandado((c) => ({ ...c, prendido }));
      avisar(prendido ? "Candado activado" : "Candado desactivado");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <>
      <FilaConInterruptor
        nombre={rotuloDeBiometria(candado.plataforma)}
        nota={candado.enLaApp ? undefined : "En la app del teléfono"}
        prendido={candado.prendido}
        quieto={!candado.enLaApp || guardando}
        alCambiar={(prendido) => void cambiarCandado(prendido)}
      />
      {aviso}
    </>
  );
}

/** Avisos: en la app, por correo, en este teléfono y el de los gastos que llegan del banco. */
export function AvisosDeCuentaV2({
  avisos,
  avisoDeGastos = null,
}: {
  avisos: { inApp: boolean; email: boolean; push?: boolean };
  /** `null` = no se ofrece (bandera de push apagada). */
  avisoDeGastos?: boolean | null;
}) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [prendidos, setPrendidos] = useState({ ...avisos, gastoNuevo: avisoDeGastos === true });
  const [guardando, setGuardando] = useState(false);
  // La fila «En este teléfono»: null mientras no se ve (sin bandera, sin plugin, en el navegador).
  const [telefono, setTelefono] = useState<{ prendido: boolean } | null>(null);

  useEffect(() => {
    if (!pushDisponible()) return;
    void estadoDelTelefono(cuentaDelArmazonActual()).then((estado) =>
      setTelefono({ prendido: estado === "activo" }),
    );
  }, []);

  const cambiarAviso = async (id: "inApp" | "email" | "gastoNuevo", prendido: boolean) => {
    if (guardando) return;
    // Se ve prendido de una vez; si no se pudo guardar, vuelve a como estaba.
    setPrendidos((v) => ({ ...v, [id]: prendido }));
    setGuardando(true);
    try {
      const res = await updateNotificationPrefAction(id, prendido);
      if (!res.ok) {
        setPrendidos((v) => ({ ...v, [id]: !prendido }));
        return avisar(res.message ?? "No se pudo guardar", "mal");
      }
      router.refresh();
    } catch {
      setPrendidos((v) => ({ ...v, [id]: !prendido }));
      avisar("No se pudo guardar", "mal");
    } finally {
      setGuardando(false);
    }
  };

  // Prender pide el permiso y registra el teléfono; si la cuenta tenía el push apagado, lo prende:
  // si no, el servidor no le mandaría nada. Apagar solo olvida ESTE teléfono: la preferencia de la
  // cuenta queda como está, porque puede tener otros.
  const cambiarTelefono = async (prendido: boolean) => {
    if (guardando || !telefono) return;
    setGuardando(true);
    try {
      if (!prendido) {
        await desactivarPush();
        setTelefono({ prendido: false });
        return;
      }
      const cuenta = cuentaDelArmazonActual();
      const resultado = cuenta ? await activarPush(cuenta) : "fallo";
      if (resultado === "denegado") {
        setTelefono({ prendido: false });
        return avisar("Activá las notificaciones de CARTERA+ en los ajustes del teléfono", "mal");
      }
      if (resultado === "fallo") return avisar("No se pudieron activar los avisos", "mal");
      setTelefono({ prendido: true });
      if (prendidos.push === false) {
        const res = await updateNotificationPrefAction("push", true);
        if (res.ok) {
          setPrendidos((v) => ({ ...v, push: true }));
          router.refresh();
        }
      }
    } catch {
      avisar("No se pudieron cambiar los avisos", "mal");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <>
      <div className="mk-rows">
        {AVISOS.map((a) => (
          <FilaConInterruptor
            key={a.id}
            nombre={a.nombre}
            nota={a.nota}
            prendido={prendidos[a.id]}
            quieto={guardando}
            alCambiar={(prendido) => void cambiarAviso(a.id, prendido)}
          />
        ))}
        {telefono ? (
          <FilaConInterruptor
            nombre={AVISO_DEL_TELEFONO.nombre}
            nota={AVISO_DEL_TELEFONO.nota}
            prendido={telefono.prendido}
            quieto={guardando}
            alCambiar={(prendido) => void cambiarTelefono(prendido)}
          />
        ) : null}
        {avisoDeGastos !== null && prendidos.push !== false ? (
          <AvisoDeGastosV2
            prendido={prendidos.gastoNuevo}
            quieto={guardando}
            alCambiar={(prendido) => void cambiarAviso("gastoNuevo", prendido)}
          />
        ) : null}
      </div>
      {aviso}
    </>
  );
}

/** Tus datos: exportar a Excel, y el camino para importar (los correos del banco). */
export function ExportarDatosV2() {
  const [aviso, avisar] = useAvisoV2();
  const [abierta, setAbierta] = useState(false);
  const [preparando, setPreparando] = useState(false);

  const descargar = async () => {
    if (preparando) return;
    setPreparando(true);
    try {
      const r = await exportHouseholdDataAction();
      if (!r.ok || !r.base64 || !r.filename)
        return avisar(r.message ?? "No pudimos generar el archivo", "mal");
      downloadBase64Xlsx(r.filename, r.base64);
      avisar("Archivo listo");
    } catch {
      avisar("No pudimos generar el archivo", "mal");
    } finally {
      setPreparando(false);
    }
  };

  const bloque = (titulo: string, nota: string, accion: ReactNode) => (
    <div className="mk-col" style={{ gap: 8 }}>
      <b>{titulo}</b>
      <p className="mk-note">{nota}</p>
      {accion}
    </div>
  );

  return (
    <>
      <FilaQueAbre nombre="Exportar o importar datos" alTocar={() => setAbierta(true)} />
      <HojaV2
        abierta={abierta}
        titulo="Exportar o importar datos"
        alCerrar={() => setAbierta(false)}
      >
        {bloque(
          "Exportar",
          "Un archivo de Excel con una hoja por tema: movimientos, presupuesto, deudas, inversiones, metas, seguros y perfil.",
          <button type="button" className="mk-btn" onClick={descargar} disabled={preparando}>
            {preparando ? "Preparando tu archivo…" : "Descargar mis datos"}
          </button>,
        )}
        {bloque(
          "Importar",
          "Tus movimientos entran solos si reenviás los avisos de tu banco a tu dirección de CARTERA+.",
          <Link className="mk-btn mk-sec" href={rutaDeSeccion("correo-y-wallet")}>
            Ir a correos del banco
          </Link>,
        )}
      </HojaV2>
      {aviso}
    </>
  );
}

/** Cerrar sesión, al pie de Cuenta. */
export function CerrarSesionV2() {
  return (
    <CerrarSesionForm style={{ display: "contents" }}>
      <button type="submit" className="mk-row">
        <div className="mk-t">
          <b className="mk-tn">Cerrar sesión</b>
        </div>
      </button>
    </CerrarSesionForm>
  );
}
