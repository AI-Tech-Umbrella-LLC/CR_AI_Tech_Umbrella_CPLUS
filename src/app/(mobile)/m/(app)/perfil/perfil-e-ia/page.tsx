import Link from "next/link";

import { isSupabaseConfigured } from "@/lib/auth/session";
import { miPermisoIAParaAjustes } from "@/lib/ai/permiso/servicio";
import { listMyMemory, type MemoryItem } from "@/modules/assistant/services/memory-service";

import { MContentCard, MSectionHeader } from "../../../components/content-kit";
import { HomeAddLauncher } from "../../../components/home-add-launcher";
import { InterruptorIA, MemoryPanel } from "../../../components/permiso-ia-aparte";
import { SeccionDeCuentaV2, SubtituloV2, TarjetaDeFilasV2 } from "../../../components/v2/cuenta-v2";
import { exigirShellV2, zonaHorariaGuardada } from "../datos-de-seccion";

/** Cuenta › Perfil financiero e IA: tu ADN financiero, los asistentes, la IA y su memoria (PR 5). */
export const dynamic = "force-dynamic";

function FilaQueLleva({ href, nombre, nota }: { href: string; nombre: string; nota: string }) {
  return (
    <Link className="mk-row" href={href}>
      <div className="mk-t">
        <b>{nombre}</b>
        <span>{nota}</span>
      </div>
      <svg className="mk-ic mk-s mk-tm" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 6l6 6-6 6" />
      </svg>
    </Link>
  );
}

export default async function PerfilEIADeCuenta() {
  exigirShellV2();
  const [ia, memoria] = await Promise.all([
    zonaHorariaGuardada().then((tz) => miPermisoIAParaAjustes(tz)),
    isSupabaseConfigured()
      ? listMyMemory().catch((): MemoryItem[] => [])
      : Promise.resolve<MemoryItem[]>([]),
  ]);
  return (
    <div className="m-scroll">
      <SeccionDeCuentaV2 id="perfil-e-ia" nombre="Perfil financiero e IA">
        <TarjetaDeFilasV2>
          <FilaQueLleva
            href="/m/mi-perfil-financiero"
            nombre="Tu ADN financiero"
            nota="Completá o editá tu perfil"
          />
          <FilaQueLleva
            href="/m/configurar"
            nombre="Mi configuración"
            nota="Presupuesto, Control, Defensa y Crecimiento"
          />
        </TarjetaDeFilasV2>
        <SubtituloV2>Inteligencia artificial</SubtituloV2>
        <TarjetaDeFilasV2>
          <InterruptorIA piel="mk" {...ia} />
        </TarjetaDeFilasV2>
        {/* Lo que el asesor recuerda de su vida: el mismo panel de la web, con la piel móvil. */}
        <MSectionHeader title="Lo que recuerdo de vos" />
        <MContentCard style={{ marginBottom: 14 }}>
          <p className="mem-empty" style={{ marginBottom: 10 }}>
            Lo que le contaste al asesor sobre tu vida y recuerda entre conversaciones. Nunca guarda
            montos: esos se leen en vivo de tu cuenta.
          </p>
          <MemoryPanel items={memoria} skin="mobile" />
        </MContentCard>
      </SeccionDeCuentaV2>
      <HomeAddLauncher />
    </div>
  );
}
