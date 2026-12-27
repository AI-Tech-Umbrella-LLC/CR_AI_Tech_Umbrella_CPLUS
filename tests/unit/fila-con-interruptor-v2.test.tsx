/** El nombre de una fila de Cuenta: exacto sin «?», y separado de él cuando lo lleva. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/modules/account/api/actions", () => ({}));
vi.mock("@/lib/push/actions", () => ({}));

import { FilaConInterruptor } from "../../src/app/(mobile)/m/components/v2/fila-con-interruptor-v2";

const pintar = (ayuda?: React.ReactNode) =>
  renderToStaticMarkup(
    <FilaConInterruptor nombre="En la app" ayuda={ayuda} prendido alCambiar={() => {}} />,
  );

describe("FilaConInterruptor", () => {
  it("sin ayuda, el nombre va solo: ni un espacio de más", () => {
    expect(pintar()).toContain("<b>En la app</b>");
  });

  it("con ayuda, el «?» va separado del nombre", () => {
    expect(pintar(<i>?</i>)).toContain("<b>En la app <i>?</i></b>");
  });
});
