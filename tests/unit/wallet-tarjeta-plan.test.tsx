import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/** «Pagos con Apple Wallet»: qué le dice a quien su plan no incluye la importación. */

const corridos = vi.hoisted(() => new Set<string>());

vi.mock("server-only", () => ({}));
// Sin jsdom: la tarjeta no dibuja nada hasta montar, así que los efectos de montaje (deps `[]`)
// corren una vez durante el render y React lo repite con el estado nuevo.
vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  const useEffect: typeof real.useEffect = (efecto, deps) => {
    const clave = efecto.toString();
    if (deps?.length !== 0 || corridos.has(clave)) return;
    corridos.add(clave);
    efecto();
  };
  return { ...real, useEffect };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/capacitor/native", async (original) => ({
  ...(await original<typeof import("@/lib/capacitor/native")>()),
  capacitorPlatform: () => "ios",
}));
vi.mock("@/modules/account/api/wallet-actions", () => ({
  activarWalletAction: vi.fn(),
  desactivarWalletAction: vi.fn(),
  regenerarTokenWalletAction: vi.fn(),
  setWalletAutoConfirmAction: vi.fn(),
  ultimoUsoWalletAction: vi.fn(),
}));

import { PLAN_LABEL } from "@/lib/plan";
import { WalletShortcutCard } from "@/modules/account/components/wallet-shortcut-card";

// Node 20 (el del CI) no trae `navigator`.
vi.stubGlobal("navigator", { userAgent: "iPhone" });

const tarjeta = (planIncluye: boolean) => {
  corridos.clear();
  return renderToStaticMarkup(
    <WalletShortcutCard
      initial={{
        enabled: false,
        autoConfirm: false,
        tieneToken: false,
        ultimoUso: null,
        planIncluye,
      }}
      shortcutUrl={null}
      shortcut27Url={null}
    />,
  );
};
const AVISO = "Tu cuenta no lo incluye.";

describe("la tarjeta de Apple Wallet y el plan", () => {
  it("si el plan no la incluye, lo dice sin nombrar ningún plan", () => {
    const html = tarjeta(false);
    expect(html).toContain("Importar mis pagos de Apple Wallet");
    expect(html).toContain(AVISO);
    // Varios planes la incluyen y cambian con la oferta.
    for (const nombre of Object.values(PLAN_LABEL)) expect(html).not.toContain(nombre);
  });

  it("si el plan la incluye, no dice nada", () => {
    const html = tarjeta(true);
    expect(html).toContain("Importar mis pagos de Apple Wallet");
    expect(html).not.toContain(AVISO);
  });
});
