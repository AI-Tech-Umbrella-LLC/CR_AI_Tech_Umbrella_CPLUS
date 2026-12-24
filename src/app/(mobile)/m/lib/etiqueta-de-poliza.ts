/** Cómo se nombra cada tipo de póliza en `/m`: en «Administrar pólizas» y en la hoja de la prima. */
export const POLICY_LABEL: Record<string, string> = {
  medico: "Protección médica",
  gastos_mayores: "Gastos médicos mayores",
  gastos_menores: "Gastos médicos menores",
  vida: "Protección de vida",
  incapacidad: "Protección por incapacidad",
  hogar: "Protección del hogar",
  vehiculo: "Vehículo",
  patrimonial: "Patrimonial",
  empresarial: "Empresarial",
  familiar: "Familiar",
  otro: "Otra cobertura",
};

/** «Protección de vida · INS»: la etiqueta de la póliza, con su aseguradora si la tiene. */
export function nombreDePoliza(tipo: string, aseguradora?: string | null): string {
  const etiqueta = POLICY_LABEL[tipo] ?? "Cobertura";
  return aseguradora ? `${etiqueta} · ${aseguradora}` : etiqueta;
}
