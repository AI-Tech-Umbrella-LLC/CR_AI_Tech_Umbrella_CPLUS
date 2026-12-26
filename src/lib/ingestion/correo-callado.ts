/**
 * ¿El correo de un banco se quedó callado? Se mira al leer: un pago de Apple Pay que espera su aviso
 * desde hace media hora o más, sin que haya llegado ningún correo de ese banco después (ni un rato
 * antes: a veces el correo le gana a Apple Pay).
 *
 * No prueba que algo falló (hay pagos que no generan correo), así que quien lo muestra no lo afirma.
 *
 * PURO y sin "server-only": quien llama trae las filas. Todo se compara como instantes, así que la
 * zona horaria de la persona no cambia nada.
 */
import { CR_BANKS } from "@/lib/ingestion/sources/common";

/** El aviso del banco suele tardar minutos, y el buzón se revisa cada 5. */
export const ESPERA_DEL_AVISO_MS = 30 * 60_000;

/**
 * Hasta cuándo un pago puede levantar el aviso. Tres días alcanzan para verlo el lunes si se pagó el
 * viernes; más viejo, ya no dice nada de cómo está el correo hoy.
 */
export const PAGO_VIEJO_MS = 3 * 24 * 60 * 60_000;

/** Cuánto le puede ganar el correo a Apple Pay. El mismo plazo que usa `wallet/ingest`. */
const EL_CORREO_GANA_MS = 30 * 60_000;

/** Pago de Apple Pay que no recibió el aviso del banco. */
export interface PagoEsperando {
  /** Cuándo entró (ISO). */
  creado: string;
  cardLast4: string | null;
  /** Nombre de la tarjeta tal como lo manda Apple Pay. */
  walletCard: string | null;
}

/** Correo que llegó de un banco. */
export interface CorreoDeBanco {
  bankCode: string;
  /** Cuándo llegó (ISO). */
  llego: string;
}

/** Tarjeta que un aviso del banco ya nombró. */
export interface TarjetaConocida {
  last4: string;
  bankCode: string;
}

const unico = (codigos: string[]): string | null => {
  const distintos = new Set(codigos);
  return distintos.size === 1 ? codigos[0]! : null;
};

/**
 * De qué banco es la tarjeta del pago, o null si no se sabe. Dos maneras de saberlo: los últimos 4
 * dígitos ya vinieron en un aviso de ese banco, o el nombre de la tarjeta dice el banco. Si apuntan a
 * más de uno, no se sabe.
 */
export function bancoDeLaTarjeta(
  pago: Pick<PagoEsperando, "cardLast4" | "walletCard">,
  conocidas: TarjetaConocida[],
): string | null {
  const nombre = pago.walletCard ?? "";
  return unico([
    ...conocidas.filter((t) => t.last4 === pago.cardLast4).map((t) => t.bankCode),
    ...CR_BANKS.filter((b) => b.brands.test(nombre)).map((b) => b.code),
  ]);
}

/** Los bancos por los que hay que avisar, cada uno una vez. */
export function bancosCallados(datos: {
  pagos: PagoEsperando[];
  /** Lo que llegó por correo en el plazo que se guarda. Sin nada de un banco, de ese no se avisa. */
  correos: CorreoDeBanco[];
  conocidas: TarjetaConocida[];
  /** Cuándo cerró la persona el aviso de cada banco (código → ISO). */
  cerrados: Record<string, string>;
  ahoraMs: number;
}): string[] {
  const { pagos, correos, conocidas, cerrados, ahoraMs } = datos;
  const ultimo = new Map<string, number>();
  for (const c of correos) {
    ultimo.set(c.bankCode, Math.max(ultimo.get(c.bankCode) ?? 0, Date.parse(c.llego)));
  }
  const out = new Set<string>();
  for (const pago of pagos) {
    const creado = Date.parse(pago.creado);
    const edad = ahoraMs - creado;
    if (!(edad >= ESPERA_DEL_AVISO_MS && edad <= PAGO_VIEJO_MS)) continue;
    const banco = bancoDeLaTarjeta(pago, conocidas);
    if (!banco) continue;
    const llego = ultimo.get(banco);
    if (llego === undefined || llego > creado - EL_CORREO_GANA_MS) continue;
    const cerrado = cerrados[banco];
    if (cerrado && Date.parse(cerrado) >= creado) continue;
    out.add(banco);
  }
  return [...out];
}
