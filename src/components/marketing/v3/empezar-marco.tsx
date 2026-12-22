import "./empezar.css";
import Link from "next/link";

/** La cabecera de las pantallas de /empezar: la marca y, a la derecha, lo que pase la página. */
export function CabeceraEmpezar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="hdr">
      <div className="wrap hd">
        <Link className="lp-brand" href="/" aria-label="CARTERA+ · volver a la portada">
          <svg className="mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <path
              d="M45 18.5 A 19 19 0 1 0 45 45.5"
              stroke="#1d1d1f"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <path
              d="M46 26 V38 M40 32 H52"
              stroke="#378451"
              strokeWidth="4.6"
              strokeLinecap="round"
            />
          </svg>
          <span className="wm">
            CARTERA<span className="p">+</span>
          </span>
        </Link>
        <nav className="lp-nav">{children}</nav>
      </div>
    </header>
  );
}

/** Los tres pasos. El plan se termina de elegir en el primero, también en /empezar/mejorar. */
export function PasosEmpezar() {
  return (
    <ol className="emp-pasos" aria-label="Progreso">
      <li className="activo">
        <i>1</i> Cuenta
      </li>
      <li>
        <i>2</i> Pago seguro
      </li>
      <li>
        <i>3</i> Listo
      </li>
    </ol>
  );
}
