/** El número de cada paso de «Pagos con Apple Wallet». */
export function Paso({ n }: { n: number }) {
  return (
    <span
      aria-hidden
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 20,
        height: 20,
        marginRight: 8,
        borderRadius: "50%",
        background: "var(--green-soft, rgba(55,132,81,0.12))",
        color: "var(--green, #378451)",
        fontSize: 11.5,
        fontWeight: 700,
        flexShrink: 0,
      }}
    >
      {n}
    </span>
  );
}
