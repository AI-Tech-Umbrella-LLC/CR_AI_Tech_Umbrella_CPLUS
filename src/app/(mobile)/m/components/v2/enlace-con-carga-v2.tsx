"use client";

import Link, { useLinkStatus } from "next/link";

/**
 * Una píldora que lleva a una pantalla que puede tardar: mientras la trae dice «Abriendo…», en vez
 * de quedarse quieta como si el toque no hubiera entrado.
 */
export function EnlaceConCargaV2({ href, children }: { href: string; children: string }) {
  return (
    <Link className="mk-pl" href={href}>
      <Texto>{children}</Texto>
    </Link>
  );
}

function Texto({ children }: { children: string }) {
  const { pending } = useLinkStatus();
  return <span aria-live="polite">{pending ? "Abriendo…" : children}</span>;
}
