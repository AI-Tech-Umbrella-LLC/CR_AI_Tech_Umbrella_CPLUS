/**
 * La X de las hojas de `/m` está dentro de la barra que se arrastra para cerrar. Si la barra captura
 * el puntero al tocar la X, el navegador le manda a ella el clic del mouse y la hoja no se cierra.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  ...(await import("../stubs/ganchos")).ganchos,
}));
vi.mock("@/app/(mobile)/m/lib/scroll-lock", () => ({
  lockBodyScroll: () => {},
  unlockBodyScroll: () => {},
}));
vi.mock("@/app/(mobile)/m/lib/overlay-stack", () => ({ pushOverlay: () => () => {} }));
vi.mock("@/app/(mobile)/m/lib/use-visual-viewport", () => ({
  useVisualViewportHeight: () => null,
}));

import { BottomSheet } from "@/app/(mobile)/m/components/form-kit/bottom-sheet";
import { buscar, dibujar, reiniciar } from "../stubs/ganchos";

const cerrar = vi.fn();
const capturar = vi.fn();
type Puntero = (e: object) => void;
/** Baja el puntero sobre la barra (o sobre la X), lo mueve `dy` y lo suelta. */
function gesto(sobreLaX: boolean, dy: number) {
  const barra = () =>
    buscar(
      dibujar(BottomSheet, { open: true, onClose: cerrar, title: "Hoja", children: null }),
      (n) => n.props.className === "m-sheet-grip",
    )[0]!.props as Record<"onPointerDown" | "onPointerMove" | "onPointerUp", Puntero>;
  barra().onPointerDown({
    clientY: 0,
    pointerId: 1,
    target: { closest: (s: string) => (sobreLaX && s === "button" ? {} : null) },
    currentTarget: { setPointerCapture: capturar },
  });
  barra().onPointerMove({ clientY: dy });
  barra().onPointerUp({});
}

beforeEach(() => {
  reiniciar();
  vi.clearAllMocks();
});

describe("la barra de la hoja", () => {
  it("no captura el puntero cuando se toca la X", () => {
    gesto(true, 200);
    expect(capturar).not.toHaveBeenCalled();
    expect(cerrar).not.toHaveBeenCalled(); // la cierra el clic del botón, no el arrastre
  });

  it("arrastrada hacia abajo sigue cerrando la hoja", () => {
    gesto(false, 120);
    expect(capturar).toHaveBeenCalledOnce();
    expect(cerrar).toHaveBeenCalledOnce();
  });

  it("un arrastre corto no la cierra", () => {
    gesto(false, 40);
    expect(cerrar).not.toHaveBeenCalled();
  });
});
