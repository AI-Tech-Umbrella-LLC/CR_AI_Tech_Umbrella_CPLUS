import { HelpTip } from "@/components/shared/help-tip";

import css from "./resultado-del-archivo.module.css";

/** El «?» de la casa con zona de toque de 44 px. */
export function Ayuda({ text, label }: { text: string; label: string }) {
  return (
    <span className={css.ayuda}>
      <HelpTip text={text} label={label} />
    </span>
  );
}
