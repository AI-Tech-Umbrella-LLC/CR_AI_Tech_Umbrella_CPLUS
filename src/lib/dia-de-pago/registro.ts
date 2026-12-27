/**
 * Día de pago: guardar los aportes, uno por uno, sin duplicar ninguno al reintentar. Puro: la acción
 * que guarda y la lectura que comprueba entran por parámetro.
 *
 * No hay una acción que guarde varios aportes de una vez, así que la mitad puede quedar guardada y
 * la otra mitad no. Tres casos:
 *
 *  - la acción dice «ok»: guardado, y no se vuelve a mandar;
 *  - la acción dice que no: falló, con su mensaje, y se sigue con el próximo;
 *  - la acción no responde (se cayó la conexión): no se sabe. Se para ahí, sin mandar los demás.
 *
 * Antes de volver a mandar un aporte que ya se intentó, se leen los aportes del mes de ese destino:
 * si hay uno nuevo por el mismo monto, ya se había guardado. Si esa lectura falla, no se manda nada.
 */
import type { AporteARegistrar, AporteHecho } from "./reparto";

export type EstadoDelAporte = "pendiente" | "guardado" | "fallo" | "sin_respuesta";

export type RenglonDelRegistro = AporteARegistrar & {
  estado: EstadoDelAporte;
  mensaje?: string;
};

export type AportesDelMes = ReadonlyMap<string, readonly AporteHecho[]>;

export type PasosDelRegistro = {
  aportar: (a: AporteARegistrar) => Promise<{ ok: boolean; message?: string }>;
  /** Los aportes de este mes por destino, leídos de nuevo; lanza si no se pudo leer. */
  leerAportes: () => Promise<AportesDelMes>;
  /**
   * Una pausa antes de comprobar un aporte sin respuesta: el servidor puede estar terminando de
   * guardarlo, y leer demasiado pronto lo daría por perdido.
   */
  esperar?: () => Promise<void>;
  /** Cada vez que cambia un renglón, para pintarlo. */
  alCambiar?: (renglones: RenglonDelRegistro[]) => void;
};

export const renglonesNuevos = (aportes: readonly AporteARegistrar[]): RenglonDelRegistro[] =>
  aportes.map((a) => ({ ...a, estado: "pendiente" }));

const mismoMonto = (a: number, b: number) => Math.abs(a - b) < 0.005;

export async function registrarAportes(
  renglones: readonly RenglonDelRegistro[],
  { aportar, leerAportes, esperar, alCambiar }: PasosDelRegistro,
): Promise<RenglonDelRegistro[]> {
  let actual = [...renglones];
  const poner = (id: string, cambio: Pick<RenglonDelRegistro, "estado" | "mensaje">) => {
    actual = actual.map((r) => (r.id === id ? { ...r, mensaje: undefined, ...cambio } : r));
    alCambiar?.(actual);
  };

  const yaIntentados = actual.filter((r) => r.estado === "fallo" || r.estado === "sin_respuesta");
  if (yaIntentados.length > 0) {
    let aportes: AportesDelMes;
    if (yaIntentados.some((r) => r.estado === "sin_respuesta")) await esperar?.();
    try {
      aportes = await leerAportes();
    } catch {
      // Sin poder comprobar, volver a mandar podría duplicar: queda todo como estaba.
      for (const r of yaIntentados)
        poner(r.id, {
          estado: r.estado,
          mensaje: "No pudimos comprobarlo, y no se envió de nuevo",
        });
      return actual;
    }
    for (const r of yaIntentados) {
      const nuevo = (aportes.get(r.id) ?? []).some(
        (a) => !r.previos.includes(a.id) && a.moneda === r.moneda && mismoMonto(a.monto, r.monto),
      );
      poner(r.id, { estado: nuevo ? "guardado" : "pendiente" });
    }
  }

  for (const r of actual.filter((x) => x.estado === "pendiente")) {
    try {
      const res = await aportar(r);
      poner(r.id, res.ok ? { estado: "guardado" } : { estado: "fallo", mensaje: res.message });
    } catch {
      poner(r.id, { estado: "sin_respuesta" });
      break;
    }
  }
  return actual;
}
