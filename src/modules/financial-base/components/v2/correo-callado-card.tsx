"use client";

/**
 * «Puede que el correo de tu banco no esté llegando», una tarjeta por banco. La usan la web y las dos
 * pantallas de /m, cada una con sus clases. No afirma que algo falló: hay pagos que no generan correo.
 */
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HelpTip } from "@/components/shared/help-tip";
import { cerrarCorreoCalladoAction } from "@/modules/financial-base/api/correo-callado-actions";
import type { BancoCallado } from "@/modules/financial-base/services/correo-callado-service";

const AYUDA =
  "Pagaste con Apple Pay y todavía no vemos el correo del banco por ese pago. Puede ser normal: no todos los pagos generan uno. Si lo esperabas, revisá en tu correo que el reenvío siga encendido.";

// El kit de siempre va a su pantalla; el v2, a la sección de Cuenta (M6 · paso 16 · PR 5).
const PIELES = {
  web: { caja: "card", boton: "btn btn-secondary", href: "/configuracion#correos-del-banco" },
  m: {
    caja: "m-cc",
    boton: "m-btn m-btn-secondary",
    href: "/m/perfil?administrar=1#correos-del-banco",
  },
  v2: { caja: "mk-card", boton: "mk-pl", href: "/m/perfil/correo-y-wallet#correos-del-banco" },
} as const;

export function CorreoCalladoCard({
  bancos,
  piel,
}: {
  bancos: BancoCallado[];
  piel: keyof typeof PIELES;
}) {
  const router = useRouter();
  const [cerrados, setCerrados] = useState<Set<string>>(() => new Set());
  const [enCurso, setEnCurso] = useState<string | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [ocupado, startTransition] = useTransition();
  const visibles = bancos.filter((b) => !cerrados.has(b.codigo));
  const { caja, boton, href } = PIELES[piel];

  // La tarjeta que se cierra se lleva el foco: vuelve a este grupo, no al inicio de la página.
  const grupo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (cerrados.size > 0 && document.activeElement === document.body) {
      grupo.current?.focus({ preventScroll: true });
    }
  }, [cerrados]);

  if (visibles.length === 0 && cerrados.size === 0) return null;

  const cerrar = (codigo: string) => {
    if (ocupado) return;
    setEnCurso(codigo);
    setFallo(null);
    startTransition(async () => {
      const res = await cerrarCorreoCalladoAction(codigo).catch(() => ({ ok: false }));
      if (!res.ok) {
        setFallo(codigo);
        return;
      }
      setCerrados((prev) => new Set(prev).add(codigo));
      router.refresh();
    });
  };

  return (
    <div
      ref={grupo}
      tabIndex={-1}
      role="group"
      aria-label="Correo del banco"
      style={
        visibles.length > 0
          ? { display: "grid", gap: 12, marginBottom: piel === "m" ? 12 : 0, outline: "none" }
          : { position: "absolute", width: 1, height: 1, overflow: "hidden", outline: "none" }
      }
    >
      <span
        role="status"
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          overflow: "hidden",
          clipPath: "inset(50%)",
        }}
      >
        {cerrados.size > 0 ? "Aviso cerrado" : null}
      </span>
      {visibles.map((b) => (
        <div
          key={b.codigo}
          className={caja}
          style={{ display: "block", padding: "14px 16px", marginBottom: 0 }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
            <div style={{ flex: 1, minWidth: 0, fontWeight: 600, fontSize: 14, lineHeight: 1.5 }}>
              Puede que el correo {b.de} no esté{" "}
              <span style={{ whiteSpace: "nowrap" }}>
                llegando <HelpTip text={AYUDA} label={`Por qué avisamos del correo ${b.de}`} />
              </span>
            </div>
            <button
              type="button"
              aria-label={`Cerrar el aviso del correo ${b.de}`}
              aria-busy={ocupado && enCurso === b.codigo}
              aria-disabled={ocupado}
              onClick={() => cerrar(b.codigo)}
              style={{
                display: "grid",
                placeItems: "center",
                flex: "none",
                width: 44,
                height: 44,
                margin: "-12px -12px -10px 0",
                padding: 0,
                border: "none",
                background: "none",
                color: "var(--muted)",
                cursor: "pointer",
              }}
            >
              <svg
                viewBox="0 0 24 24"
                width={18}
                height={18}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.9}
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <Link
            className={boton}
            style={{ display: "inline-flex", minHeight: 44, marginTop: 10, fontSize: 13.5 }}
            href={href}
          >
            Abrir Correos del banco
          </Link>
          <p
            role="alert"
            style={{
              fontSize: 12.5,
              margin: fallo === b.codigo ? "8px 0 0" : 0,
              color: "var(--neg)",
            }}
          >
            {fallo === b.codigo ? "No pudimos cerrar el aviso. Probá de nuevo." : null}
          </p>
        </div>
      ))}
    </div>
  );
}
