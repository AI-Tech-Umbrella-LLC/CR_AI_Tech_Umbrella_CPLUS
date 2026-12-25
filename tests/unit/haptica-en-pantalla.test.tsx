/**
 * Cuándo vibra el teléfono: al guardar un movimiento y al contestar «Hoy no gasté», y en ningún
 * otro caso. No monta nada en un navegador: pinta el componente con `react-dom/server`, se queda
 * con los botones de lo que devolvió y llama a su `onClick`.
 */
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { NudgeCopy } from "../../src/lib/rhythm/nudge-copy";

const m = vi.hoisted(() => ({
  vibrar: vi.fn(),
  gasto: vi.fn(),
  ingreso: vi.fn(),
  traslado: vi.fn(),
  carga: vi.fn(),
  avisar: vi.fn(),
  push: vi.fn(),
  responder: vi.fn(async () => {}),
  aviso: null as unknown,
}));

vi.mock("@/lib/capacitor/haptica", () => ({ vibrar: m.vibrar }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: m.push, refresh: () => {} }),
}));
// En el servidor `startTransition` lanza: acá corre lo que le pasan.
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useTransition: () => [false, (f: () => void) => f()],
}));

vi.mock("@/modules/financial-base/api/v2-actions", () => ({
  addTransactionAction: m.gasto,
  receivePartialIncomeAction: m.ingreso,
  addTransferAction: m.traslado,
  getSpendFormDataAction: vi.fn(),
  getIncomeFormDataAction: vi.fn(),
}));
vi.mock("../../src/app/(mobile)/m/lib/registrar-v2", async (original) => ({
  ...(await original<typeof import("../../src/app/(mobile)/m/lib/registrar-v2")>()),
  cargaDeRegistro: m.carga,
}));
vi.mock("../../src/app/(mobile)/m/components/v2/hoja-v2", () => ({
  HojaV2: () => null,
  useAvisoV2: () => [null, m.avisar],
}));

vi.mock("@/lib/rhythm/actions", () => ({ dismissRhythmNudgeAction: vi.fn() }));
vi.mock("@/lib/rhythm/use-aviso-ritmo", () => ({
  useAvisoRitmo: () => ({ aviso: m.aviso, setAviso: () => {}, responder: m.responder }),
}));
vi.mock("../../src/app/(mobile)/m/lib/alto-en-variable", () => ({
  useAltoEnVariable: () => () => {},
}));
vi.mock("../../src/app/(mobile)/m/lib/app-lock", () => ({
  isNativeApp: () => false,
  onAppPause: vi.fn(),
  onAppResume: vi.fn(),
}));

import { MobileRhythmNudge } from "../../src/app/(mobile)/m/components/mobile-rhythm-nudge";
import { RegistrarV2 } from "../../src/app/(mobile)/m/components/v2/registrar-v2";
import { copyCierre, copyRegistroDiario, copyVentana } from "../../src/lib/rhythm/nudge-copy";

type PropsDeBoton = {
  children?: ReactNode;
  className?: string;
  "aria-label"?: string;
  onClick?: () => unknown;
};

/** Todos los `<button>` del árbol que devolvió el componente. */
function botones(nodo: ReactNode): ReactElement<PropsDeBoton>[] {
  return Children.toArray(nodo).flatMap((n) => {
    if (!isValidElement<PropsDeBoton>(n)) return [];
    return [...(n.type === "button" ? [n] : []), ...botones(n.props.children)];
  });
}

/** Pinta el componente (así sus hooks corren de verdad) y toca el botón que cumpla. */
async function tocar(pintar: () => ReactNode, cual: (p: PropsDeBoton) => boolean) {
  let arbol: ReactNode = null;
  const Captura = () => {
    arbol = pintar();
    return arbol;
  };
  renderToStaticMarkup(<Captura />);
  const encontrados = botones(arbol).filter((b) => cual(b.props));
  expect(encontrados).toHaveLength(1);
  await encontrados[0]!.props.onClick!();
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("window", { dispatchEvent: () => true });
  return () => vi.unstubAllGlobals();
});

describe("guardar un movimiento", () => {
  const acciones = { gasto: m.gasto, ingreso: m.ingreso, traslado: m.traslado };
  const tipos = ["gasto", "ingreso", "traslado"] as const;
  const guardar = () =>
    tocar(
      () =>
        RegistrarV2({ abierta: true, vez: 1, alCerrar: () => {}, alPedirMasOpciones: () => {} }),
      (p) => p.className === "mk-btn",
    );

  it.each(tipos)("%s guardado: una vibración, y recién con la respuesta", async (tipo) => {
    m.carga.mockReturnValue({ tipo, carga: {} });
    acciones[tipo].mockImplementation(async () => {
      expect(m.vibrar).not.toHaveBeenCalled();
      return { ok: true };
    });
    await guardar();
    expect(acciones[tipo]).toHaveBeenCalledTimes(1);
    expect(m.vibrar.mock.calls).toEqual([["guardado"]]);
    expect(m.avisar).not.toHaveBeenCalledWith(expect.anything(), "mal");
  });

  it.each(tipos)("%s que el servidor no acepta, o que se cae: nada", async (tipo) => {
    m.carga.mockReturnValue({ tipo, carga: {} });
    acciones[tipo].mockResolvedValueOnce({ ok: false, message: "No" });
    await guardar();
    acciones[tipo].mockRejectedValueOnce(new Error("sin red"));
    await guardar();
    expect(m.avisar.mock.calls).toEqual([
      ["No", "mal"],
      ["No se pudo guardar", "mal"],
    ]);
    expect(m.vibrar).not.toHaveBeenCalled();
  });

  it("si falta un dato: nada", async () => {
    m.carga.mockReturnValue({ falta: "Falta el monto" });
    await guardar();
    expect(m.avisar).toHaveBeenCalledWith("Falta el monto", "mal");
    expect(m.vibrar).not.toHaveBeenCalled();
  });
});

describe("el aviso del ritmo", () => {
  const diario = copyRegistroDiario("tu");
  const otros = [
    copyVentana({ voz: "tu", mes: "agosto", diasRestantes: 3, sobresConPresupuesto: 0 }),
    copyCierre({ voz: "tu", mes: "agosto", pendientes: ["registrar la renta"] }),
  ];
  const tocarAviso = (aviso: NudgeCopy, cual: (p: PropsDeBoton) => boolean) => {
    m.aviso = aviso;
    return tocar(MobileRhythmNudge, cual);
  };
  const equis = (p: PropsDeBoton) => p["aria-label"] === "Cerrar aviso";

  it("«Hoy no gasté»: un toque", async () => {
    await tocarAviso(diario, (p) => p.children === "Hoy no gasté");
    expect(m.vibrar.mock.calls).toEqual([["toque"]]);
    expect(m.responder).toHaveBeenCalledTimes(1);
  });

  it("la X y el botón principal del mismo aviso: nada", async () => {
    await tocarAviso(diario, equis);
    await tocarAviso(diario, (p) => p.children === diario.cta);
    expect(m.responder).toHaveBeenCalledTimes(2);
    expect(m.vibrar).not.toHaveBeenCalled();
  });

  it.each(otros)("$kind: ninguno de sus botones vibra", async (aviso) => {
    await tocarAviso(aviso, (p) => p.children === aviso.descartar);
    await tocarAviso(aviso, (p) => p.children === aviso.cta);
    await tocarAviso(aviso, equis);
    expect(m.responder).toHaveBeenCalledTimes(3);
    expect(m.vibrar).not.toHaveBeenCalled();
  });
});
