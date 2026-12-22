import { Icon } from "@/components/ui/icon";

/** El candado junto al nombre de un destino que el plan no incluye. El texto es para lectores. */
export function CandadoPlan() {
  return (
    <>
      <Icon
        name="lock"
        width={2.2}
        style={{
          display: "inline-block",
          width: 12,
          height: 12,
          marginLeft: 5,
          verticalAlign: "-1px",
          flex: "none",
        }}
      />
      <span className="sr-only"> (no incluido en tu plan)</span>
    </>
  );
}
