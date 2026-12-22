import { Icon } from "@/components/ui/icon";

/**
 * El candado chico al lado del nombre de un destino que el plan de la cuenta no incluye. Solo
 * avisa: el enlace sigue funcionando y lleva a la pantalla de bloqueo con la oferta.
 *
 * El nombre del plan va escrito y no sale de `@/lib/plan`: esto se carga en todas las pantallas
 * del panel y arrastraría la tabla entera de planes. `crecimiento-bloqueo.test.tsx` los compara.
 */
export function CandadoPlan() {
  const texto = "Incluido en el plan Pro";
  return (
    <span className="nav-candado" role="img" aria-label={texto} data-tip={texto}>
      <Icon name="lock" width={2.2} />
    </span>
  );
}
