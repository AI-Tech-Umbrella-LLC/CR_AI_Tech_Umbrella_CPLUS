/**
 * Planes · Metas de `/m` v2 (`lib/planes-metas-v2`). Lo que hay que demostrar: que el titular y
 * cada tarjeta dicen lo que el mockup dice, que «a tiempo» es la regla del motor de prioridades, y
 * que el simulador hace la cuenta del mockup.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  mesesParaLlegar,
  mesQueLlega,
  planesMetasV2,
  redondoHacia,
  simularAporte,
  type MetaDeEntrada,
} from "../../src/app/(mobile)/m/lib/planes-metas-v2";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;
const HOY = "2026-12-18";

/** Las tres metas del mockup. */
const LAPTOP: MetaDeEntrada = {
  id: "laptop",
  nombre: "Laptop nueva",
  objetivo: 600_000,
  ahorrado: 510_000,
  aporte: 20_000,
};
const CASA: MetaDeEntrada = {
  id: "casa",
  nombre: "Prima de la casa",
  objetivo: 6_000_000,
  ahorrado: 4_200_000,
  aporte: 60_000,
};
const VIAJE: MetaDeEntrada = {
  id: "viaje",
  nombre: "Viaje a Europa",
  objetivo: 2_400_000,
  ahorrado: 1_150_000,
  aporte: 70_000,
};
const DEL_MOCKUP = [LAPTOP, CASA, VIAJE];

const armar = (metas: MetaDeEntrada[] = DEL_MOCKUP, masRezagada: string | null = "viaje") =>
  planesMetasV2({ hoyISO: HOY, metas, masRezagada }, fmt);

describe("planesMetasV2 · el titular del mockup", () => {
  const vm = armar();

  it("cuenta las metas, suma lo ahorrado y dice qué parte del total es", () => {
    expect(vm.ojo).toBe("3 metas activas");
    expect(vm.etiqueta).toBe("Ahorrado para tus metas · 65 % del total");
    expect(vm.ahorrado).toBe(5_860_000);
  });

  it("si todas van a tiempo lo dice, con lo que se aporta entre todas", () => {
    expect(vm.veredicto).toEqual({
      texto: "Las 3 van a tiempo con ₡150.000 al mes",
      tono: "pos",
    });
    expect(armar([LAPTOP]).veredicto.texto).toBe("Va a tiempo con ₡20.000 al mes");
    expect(armar([LAPTOP]).ojo).toBe("1 meta activa");
  });

  it("una meta con fecha va a tiempo si su aporte alcanza lo que pide el motor de prioridades", () => {
    const justa = armar([{ ...VIAJE, fecha: "2028-06-30", requerido: 70_000 }]);
    expect(justa.veredicto.tono).toBe("pos");
    // La tolerancia de un céntimo del motor.
    expect(armar([{ ...VIAJE, requerido: 70_000.01 }]).veredicto.tono).toBe("pos");
    expect(armar([{ ...VIAJE, requerido: 70_000.02 }]).veredicto.tono).toBe("aviso");
  });

  it("las que no llegan se cuentan; con una sola meta se dice directo", () => {
    const tarde = { ...VIAJE, fecha: "2027-06-30", requerido: 210_000 };
    expect(armar([LAPTOP, CASA, tarde]).veredicto).toEqual({
      texto: "1 de 3 necesita más aporte",
      tono: "aviso",
    });
    expect(armar([LAPTOP, { ...CASA, aporte: 0 }, tarde]).veredicto.texto).toBe(
      "2 de 3 necesitan más aporte",
    );
    expect(armar([tarde]).veredicto.texto).toBe("Necesita más aporte para llegar a tiempo");
  });

  it("una meta cumplida va a tiempo aunque ya no se le aporte", () => {
    const cumplida = { ...LAPTOP, ahorrado: 600_000, aporte: 0 };
    expect(armar([cumplida]).veredicto.tono).toBe("pos");
    expect(armar([cumplida]).metas[0]).toMatchObject({ avance: 100, nota: "Meta cumplida" });
  });

  it("sin metas lo dice y no arma tarjetas ni simulador", () => {
    const vacio = armar([], null);
    expect(vacio).toMatchObject({
      ojo: "Sin metas",
      etiqueta: "Ahorrado para tus metas",
      ahorrado: 0,
      metas: [],
      simulador: null,
    });
    expect(vacio.veredicto).toEqual({ texto: "Todavía no hay metas con objetivo", tono: "neutro" });
    expect(vacio.vacio?.titulo).toBe("Todavía no hay metas");
    expect(armar().vacio).toBeNull();
  });
});

describe("planesMetasV2 · una tarjeta por meta", () => {
  const { metas } = armar();

  it("el anillo, lo ahorrado contra el objetivo y cuándo llega, como en el mockup", () => {
    expect(metas).toEqual([
      {
        id: "laptop",
        nombre: "Laptop nueva",
        avance: 85,
        color: null,
        detalle: "₡510.000 de ₡600.000",
        nota: "₡20.000 al mes · llega en may 2027",
      },
      {
        id: "casa",
        nombre: "Prima de la casa",
        avance: 70,
        color: "var(--c2)",
        detalle: "₡4.200.000 de ₡6.000.000",
        nota: "₡60.000 al mes · llega en jun 2029",
      },
      {
        id: "viaje",
        nombre: "Viaje a Europa",
        avance: 48,
        color: "var(--c4)",
        detalle: "₡1.150.000 de ₡2.400.000",
        nota: "₡70.000 al mes · llega en jun 2028",
      },
    ]);
  });

  it("sin aporte no promete una fecha; si va tarde dice cuándo llega y cuánto pide llegar", () => {
    expect(armar([{ ...CASA, aporte: 0 }]).metas[0]!.nota).toBe("Sin aporte mensual");
    expect(armar([{ ...VIAJE, fecha: "2027-06-30", requerido: 210_000 }]).metas[0]!.nota).toBe(
      "Llega en jun 2028 · necesita ₡210.000 al mes",
    );
  });

  it("el avance no pasa de 100 ni baja de 0", () => {
    expect(armar([{ ...LAPTOP, ahorrado: 900_000 }]).metas[0]!.avance).toBe(100);
    expect(armar([{ ...LAPTOP, ahorrado: -5 }]).metas[0]).toMatchObject({
      avance: 0,
      detalle: "₡0 de ₡600.000",
    });
  });

  it("un sobre sin objetivo va al final, sin anillo de avance, y no cuenta en el total", () => {
    const sobre = { id: "s", nombre: "Colchón", objetivo: 0, ahorrado: 300_000, aporte: 10_000 };
    const vm = armar([sobre, ...DEL_MOCKUP]);
    expect(vm.metas.map((m) => m.id)).toEqual(["laptop", "casa", "viaje", "s"]);
    expect(vm.metas[3]).toMatchObject({
      avance: null,
      detalle: "₡300.000 ahorrados",
      nota: "₡10.000 al mes · sin objetivo",
    });
    expect(vm).toMatchObject({ ojo: "3 metas activas", ahorrado: 5_860_000 });
    expect(vm.veredicto.texto).toBe("Las 3 van a tiempo con ₡150.000 al mes");
    expect(armar([{ ...sobre, aporte: 0 }]).metas[0]!.nota).toBe("Sin objetivo");
    // Solo sobres: hay algo que mostrar, pero ninguna meta con objetivo.
    expect(armar([sobre])).toMatchObject({ ojo: "Sin metas", vacio: null, simulador: null });
  });

  it("un saldo negativo de una meta no le resta a lo ahorrado en las demás", () => {
    expect(armar([LAPTOP, { ...CASA, ahorrado: -50_000 }]).ahorrado).toBe(510_000);
  });

  it("los colores siguen la paleta y vuelven a empezar", () => {
    const siete = Array.from({ length: 7 }, (_, i) => ({ ...LAPTOP, id: `m${i}` }));
    expect(armar(siete).metas.map((m) => m.color)).toEqual([
      null,
      "var(--c2)",
      "var(--c4)",
      "var(--c3)",
      "var(--c6)",
      "var(--c5)",
      null,
    ]);
  });
});

describe("el simulador «¿Y si le sumás?»", () => {
  const { simulador } = armar();

  it("es la meta más rezagada, con el recorrido del mockup: hasta ₡100.000 de a ₡5.000", () => {
    expect(simulador).toEqual({
      id: "viaje",
      nombre: "Viaje a Europa",
      pregunta: "¿Y si le sumás?",
      falta: 1_250_000,
      aporte: 70_000,
      maximo: 100_000,
      paso: 5_000,
      inicial: 25_000,
      color: "var(--c4)",
    });
  });

  it("si la más rezagada ya se cumplió o no viene, toma la primera que falte", () => {
    const cumplida = { ...VIAJE, ahorrado: 2_400_000 };
    expect(armar([LAPTOP, CASA, cumplida]).simulador?.id).toBe("laptop");
    expect(armar(DEL_MOCKUP, null).simulador?.id).toBe("laptop");
    expect(armar([{ ...LAPTOP, ahorrado: 600_000 }], "laptop").simulador).toBeNull();
  });

  it("sin aporte, el recorrido se mide contra llegar en un año", () => {
    const s = armar([{ ...VIAJE, aporte: 0 }]).simulador!;
    // Faltan ₡1.250.000: ₡104.167 al mes → ₡100.000 de a ₡5.000.
    expect(s).toMatchObject({ aporte: 0, maximo: 100_000, paso: 5_000 });
  });

  it("hace la cuenta del mockup: con ₡25.000 más llega en feb 2028, 4 meses antes", () => {
    expect(simularAporte(simulador!, 25_000, HOY)).toEqual({
      llega: "feb 2028",
      antes: "4 meses antes",
      mejora: true,
    });
    expect(simularAporte(simulador!, 0, HOY)).toEqual({
      llega: "jun 2028",
      antes: "Sin cambio",
      mejora: false,
    });
    // ₡1.250.000 ÷ ₡75.000 = 16,7 → 17 meses: uno antes que los 18 de hoy.
    expect(simularAporte(simulador!, 5_000, HOY).antes).toBe("1 mes antes");
  });

  it("sin aporte hoy: nada no llega; con algo, empieza a avanzar", () => {
    const s = { falta: 1_250_000, aporte: 0 };
    expect(simularAporte(s, 0, HOY)).toEqual({ llega: null, antes: "Sin aporte", mejora: false });
    expect(simularAporte(s, 50_000, HOY)).toEqual({
      llega: "ene 2029",
      antes: "Empieza a avanzar",
      mejora: true,
    });
  });
});

describe("las piezas sueltas", () => {
  it("mesQueLlega cruza el año, y setiembre es «set»", () => {
    expect(mesQueLlega(HOY, 0)).toBe("dic 2026");
    expect(mesQueLlega(HOY, 1)).toBe("ene 2027");
    expect(mesQueLlega(HOY, 9)).toBe("set 2027");
    expect(mesQueLlega("2026-01-05", 11)).toBe("dic 2026");
    expect(mesQueLlega("2026-01-05", 12)).toBe("ene 2027");
  });

  it("mesesParaLlegar redondea hacia arriba; sin aporte no hay fecha; sin falta, cero", () => {
    expect(mesesParaLlegar(90_000, 20_000)).toBe(5);
    expect(mesesParaLlegar(100_000, 20_000)).toBe(5);
    expect(mesesParaLlegar(100_000, 0)).toBeNull();
    expect(mesesParaLlegar(0, 0)).toBe(0);
  });

  it("redondoHacia baja a 1, 2 o 5 por una potencia de diez", () => {
    expect([105_000, 30_000, 75_000, 999, 7, 0, -4].map(redondoHacia)).toEqual([
      100_000, 20_000, 50_000, 500, 5, 0, 0,
    ]);
  });
});

describe("la pantalla y su cableado", () => {
  const existe = (ruta: string) => {
    try {
      return leer(ruta);
    } catch {
      return "";
    }
  };
  const componente = existe("src/app/(mobile)/m/components/v2/planes-metas-v2.tsx");
  const simulador = existe("src/app/(mobile)/m/components/v2/simulador-de-meta-v2.tsx");
  const pagina = existe("src/app/(mobile)/m/(app)/metas/page.tsx");
  const datos = existe("src/app/(mobile)/m/lib/planes-metas-datos.ts");
  const motor = leer("src/app/(mobile)/m/lib/planes-metas-v2.ts");

  it("toda clase es del mockup portado (`mk-`), y la pantalla es de servidor", () => {
    for (const fuente of [componente, simulador]) {
      expect(fuente).not.toBe("");
      expect(fuente).not.toMatch(/className="(?!mk-)/);
    }
    expect(componente).not.toContain('"use client"');
    expect(simulador).toContain('"use client"');
  });

  it("el anillo usa las medidas del mockup y el deslizador su alto de 44 px", () => {
    expect(componente).toContain('viewBox="0 0 36 36"');
    expect(componente).toContain('r="15.915"');
    expect(componente).toContain("strokeDasharray: `${m.avance} 100`");
    expect(simulador).toContain('type="range"');
    expect(simulador).toContain("height: 44");
  });

  it("con la bandera apagada la página es la de siempre; gastar y los movimientos siguen a un toque", () => {
    expect(pagina).toMatch(/if \(mShellV2Enabled\(\) && !administrar\) \{/);
    expect(pagina).toContain("<GoalManager");
    expect(componente).toContain("Gastar y movimientos");
    expect(componente).not.toContain("Administrar metas");
  });

  it("los datos se componen de lo que ya calcula la app; nada se decide de nuevo", () => {
    for (const servicio of ["getControlSummary()", "rankSavingsGoalsByLag(", "requiredMonthly"])
      expect(datos).toContain(servicio);
    expect(datos).not.toMatch(/\.from\("/);
    // Rutas directas: el barrel de control arrastra componentes con gráficos al teléfono.
    expect(datos).not.toMatch(/from "@\/modules\/[a-z-]+"/);
    // El motor lo usa también el navegador: no puede traer nada de servidor.
    expect(motor).not.toMatch(/server-only|@\/modules|@\/lib/);
  });
});
