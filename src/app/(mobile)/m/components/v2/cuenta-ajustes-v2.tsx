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
import type { AjusteDeGasto, AjustesDeGasto } from "@/lib/notifications/preferences";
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
  avisosALaVista,
  monedaALaVista,
  rotuloDeBiometria,
  type Apariencia,
} from "../../lib/cuenta-v2";
import { CerrarSesionForm } from "../cerrar-sesion-form";
import { useThemeMode } from "../use-theme-mode";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

/** Se descarga solo cuando se pinta, y solo se pinta con la bandera de push prendida. */
const AvisosDeGastoV2 = dynamic(() =>
  import("./avisos-de-gasto-v2").then((m) => m.AvisosDeGastoV2),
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

/** Una fila con su interruptor (`sw` del mockup). */
export function FilaConInterruptor({
  nombre,
  nota,
  ayuda,
  prendido,
  quieto = false,
  alCambiar,
}: {
  nombre: string;
  nota?: string;
  /** El «?» junto al nombre. */
  ayuda?: ReactNode;
  prendido: boolean;
  /** No se puede tocar: mientras guarda, o donde no aplica. */
  quieto?: boolean;
  alCambiar: (prendido: boolean) => void;
}) {
  return (
    <div className="mk-row">
      <div className="mk-t">
        <b>
          {nombre} {ayuda}
        </b>
        {nota ? <span>{nota}</span> : null}
      </div>
      <button
        type="button"
        className={prendido ? "mk-sw" : "mk-sw mk-off"}
        aria-label={nombre}
        aria-pressed={prendido}
        disabled={quieto}
        onClick={() => alCambiar(!prendido)}
      />
    </div>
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

/** Preferencias: la moneda principal, la apariencia y reducir el movimiento. */
export function PreferenciasDeCuentaV2({ moneda }: { moneda: string }) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const { mode, setMode } = useThemeMode();
  const [abierta, setAbierta] = useState<"moneda" | "apariencia" | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [reducir, setReducir] = useState(false);
  const [sinVidrio, setSinVidrio] = useState({ propio: false, sistema: false });

  // Lo que el guion de arranque ya dejó puesto en `<html>` (`GUION_DE_PREFERENCIAS`), y lo que trae
  // el puente del iPhone, que puede llegar después o cambiar con la app abierta.
  useEffect(() => {
    const html = document.documentElement;
    setReducir(html.hasAttribute(ATRIBUTO.reducirMovimiento));
    const leer = () =>
      setSinVidrio({
        propio: html.hasAttribute(ATRIBUTO.reducirTransparencia),
        sistema: html.hasAttribute(ATRIBUTO.sistemaSinTransparencia),
      });
    leer();
    const observador = new MutationObserver(leer);
    observador.observe(html, {
      attributes: true,
      attributeFilter: [ATRIBUTO.reducirTransparencia, ATRIBUTO.sistemaSinTransparencia],
    });
    return () => observador.disconnect();
  }, []);

  const elegirMoneda = async (codigo: string) => {
    if (codigo === moneda) return setAbierta(null);
    setGuardando(true);
    try {
      const res = await updateCurrencyAction(codigo);
      if (!res.ok) return avisar(res.message ?? "No se pudo cambiar la moneda", "mal");
      avisar("Moneda actualizada");
      setAbierta(null);
      router.refresh();
    } catch {
      avisar("No se pudo cambiar la moneda", "mal");
    } finally {
      setGuardando(false);
    }
  };

  const cambiarMovimiento = (prendido: boolean) => {
    setReducir(prendido);
    document.documentElement.toggleAttribute(ATRIBUTO.reducirMovimiento, prendido);
    guardarEnElTelefono(PREFERENCIA.reducirMovimiento, prendido);
  };

  const cambiarTransparencia = (prendido: boolean) => {
    document.documentElement.toggleAttribute(ATRIBUTO.reducirTransparencia, prendido);
    guardarEnElTelefono(PREFERENCIA.reducirTransparencia, prendido);
  };

  return (
    <>
      <div className="mk-rows">
        <FilaQueAbre
          nombre="Moneda principal"
          valor={monedaALaVista(moneda, currencySymbol(moneda))}
          alTocar={() => setAbierta("moneda")}
        />
        <FilaQueAbre
          nombre="Apariencia"
          valor={aparienciaALaVista(mode)}
          alTocar={() => setAbierta("apariencia")}
        />
        <FilaConInterruptor
          nombre="Reducir movimiento"
          nota="Sin animaciones ni rebotes"
          prendido={reducir}
          alCambiar={cambiarMovimiento}
        />
        {/* Si el iPhone ya lo pide en Accesibilidad, manda el sistema: se ve prendido y quieto. */}
        <FilaConInterruptor
          nombre="Reducir transparencia"
          nota={
            sinVidrio.sistema
              ? "Lo pide el iPhone en Accesibilidad"
              : "Fondos sólidos en vez de vidrio"
          }
          prendido={sinVidrio.propio || sinVidrio.sistema}
          quieto={sinVidrio.sistema}
          alCambiar={cambiarTransparencia}
        />
      </div>

      <HojaV2
        abierta={abierta === "moneda"}
        titulo="Moneda principal"
        alCerrar={() => setAbierta(null)}
      >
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

      <HojaV2
        abierta={abierta === "apariencia"}
        titulo="Apariencia"
        alCerrar={() => setAbierta(null)}
      >
        <Opciones
          opciones={APARIENCIAS.map((a) => ({ id: a.id, nombre: a.nombre }))}
          elegida={mode}
          alElegir={(id) => {
            setMode(id as Apariencia);
            setAbierta(null);
          }}
        />
      </HojaV2>

      {aviso}
    </>
  );
}

/** Seguridad: pedir la biometría al abrir, abrir con los montos ocultos y los avisos. */
export function SeguridadDeCuentaV2({
  avisos,
  avisosDeGasto = null,
}: {
  avisos: { inApp: boolean; email: boolean; push?: boolean };
  /** `null` = no se ofrece (bandera de push apagada). */
  avisosDeGasto?: AjustesDeGasto | null;
}) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [abierta, setAbierta] = useState(false);
  const [prendidos, setPrendidos] = useState<typeof avisos & Partial<AjustesDeGasto>>({
    ...avisos,
    ...avisosDeGasto,
  });
  const [guardando, setGuardando] = useState(false);
  const [ocultar, setOcultar] = useState(false);
  // El candado es de la app del teléfono: en un navegador no hay biometría que pedir.
  const [candado, setCandado] = useState<{
    enLaApp: boolean;
    plataforma: "ios" | "android" | null;
    prendido: boolean;
  }>({ enLaApp: false, plataforma: null, prendido: false });
  // La fila «En este teléfono»: null mientras no se ve (sin bandera, sin plugin, en el navegador).
  const [telefono, setTelefono] = useState<{ prendido: boolean } | null>(null);

  useEffect(() => {
    if (!pushDisponible()) return;
    void estadoDelTelefono(cuentaDelArmazonActual()).then((estado) =>
      setTelefono({ prendido: estado === "activo" }),
    );
  }, []);

  useEffect(() => {
    try {
      setOcultar(localStorage.getItem(PREFERENCIA.ocultarMontos) === "1");
    } catch {
      /* sin almacenamiento: queda apagado */
    }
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

  const cambiarOcultar = (prendido: boolean) => {
    setOcultar(prendido);
    guardarEnElTelefono(PREFERENCIA.ocultarMontos, prendido);
  };

  const cambiarAviso = async (id: "inApp" | "email" | AjusteDeGasto, prendido: boolean) => {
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
        <FilaConInterruptor
          nombre={rotuloDeBiometria(candado.plataforma)}
          nota={candado.enLaApp ? undefined : "En la app del teléfono"}
          prendido={candado.prendido}
          quieto={!candado.enLaApp || guardando}
          alCambiar={(prendido) => void cambiarCandado(prendido)}
        />
        <FilaConInterruptor
          nombre="Ocultar montos al abrir"
          prendido={ocultar}
          alCambiar={cambiarOcultar}
        />
        <FilaQueAbre
          nombre="Avisos"
          valor={avisosALaVista(prendidos, telefono?.prendido)}
          alTocar={() => setAbierta(true)}
        />
      </div>

      <HojaV2 abierta={abierta} titulo="Avisos" alCerrar={() => setAbierta(false)}>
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
          {avisosDeGasto && prendidos.push !== false ? (
            <AvisosDeGastoV2
              ajustes={{ ...avisosDeGasto, ...prendidos }}
              quieto={guardando}
              alCambiar={(id, prendido) => void cambiarAviso(id, prendido)}
            />
          ) : null}
        </div>
      </HojaV2>

      {aviso}
    </>
  );
}

/** Exportar o importar los datos, y cerrar sesión. */
export function DatosDeCuentaV2() {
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
      <div className="mk-rows">
        <FilaQueAbre nombre="Exportar o importar datos" alTocar={() => setAbierta(true)} />
        <CerrarSesionForm style={{ display: "contents" }}>
          <button type="submit" className="mk-row">
            <div className="mk-t">
              <b className="mk-tn">Cerrar sesión</b>
            </div>
          </button>
        </CerrarSesionForm>
      </div>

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
          <Link className="mk-btn mk-sec" href="/m/perfil?administrar=1">
            Ir a correos del banco
          </Link>,
        )}
      </HojaV2>

      {aviso}
    </>
  );
}
