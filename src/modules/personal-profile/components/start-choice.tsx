"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon, type IconName } from "@/components/ui/icon";
import { BrandMark } from "@/components/layout/brand-mark";
import { startManualAction } from "@/modules/personal-profile/api/actions";
import { cn } from "@/lib/utils";

type Choice = "guided" | "manual";

const OPTIONS: { id: Choice; icon: IconName; title: string; desc: string; badge?: string }[] = [
  {
    id: "guided",
    icon: "spark",
    title: "Guiame paso a paso",
    desc: "Unas preguntas cortas para armar tu perfil y darte un diagnóstico.",
    badge: "Recomendado",
  },
  {
    id: "manual",
    icon: "budget",
    title: "Prefiero cargarlo yo",
    desc: "Vas directo a la app y agregás tus ingresos, gastos, metas y deudas a tu ritmo.",
  },
];

export function StartChoice({ onGuided }: { onGuided: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState<Choice | null>(null);
  const [error, setError] = useState<string | null>(null);

  const choose = async (id: Choice) => {
    setError(null);
    if (id === "guided") {
      onGuided();
      return;
    }
    setBusy(id);
    const res = await startManualAction();
    if (res.ok) {
      router.push("/dashboard");
      router.refresh();
    } else {
      setBusy(null);
      setError(res.message ?? "Algo salió mal. Intentá de nuevo.");
    }
  };

  return (
    <div className="wiz-canvas wiz-stage" style={{ minHeight: "100vh", justifyContent: "center" }}>
      <section className="step-frame">
        <div className="wiz-brand">
          <BrandMark />
          <div className="brand-name">
            CARTERA<span className="ascend">+</span>
          </div>
        </div>
        <div className="wiz-brand-sub">Tu asesor financiero personal</div>

        <div style={{ textAlign: "center" }}>
          <div className="step-eyebrow">Te damos la bienvenida</div>
          <h1 className="step-title">
            ¿Cómo querés <span className="it">empezar</span>?
          </h1>
          <p className="step-sub" style={{ marginInline: "auto", maxWidth: 460 }}>
            Elegí la forma que más te sirva. Podés cambiar de opinión cuando quieras.
          </p>
        </div>

        {error ? <div className="auth-msg warn">{error}</div> : null}

        <div className="opt-list">
          {OPTIONS.map((o) => (
            <button
              key={o.id}
              className={cn("opt", busy === o.id && "selected")}
              onClick={() => choose(o.id)}
              disabled={busy !== null}
              style={{ textAlign: "left", opacity: busy && busy !== o.id ? 0.5 : 1 }}
            >
              <span className="opt-icon">
                <Icon name={o.icon} filled={o.icon === "spark"} />
              </span>
              <span style={{ minWidth: 0 }}>
                <span className="opt-name">
                  {o.title}
                  {o.badge ? <span className="badge-rec">{o.badge}</span> : null}
                </span>
                <span className="opt-desc">{o.desc}</span>
                {busy === o.id ? (
                  <span className="muted" style={{ display: "block", fontSize: 12, marginTop: 6 }}>
                    Preparando…
                  </span>
                ) : null}
              </span>
            </button>
          ))}
        </div>

        <div className="callout" style={{ marginTop: 22 }}>
          <div className="ico">
            <Icon name="defense" width={2.4} />
          </div>
          <div className="callout-text">
            <strong>Tu información es privada.</strong> Nada se comparte ni se ejecuta sin tu
            confirmación.
          </div>
        </div>
      </section>
    </div>
  );
}
