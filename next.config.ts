import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";
import { buildSecurityHeaders } from "./src/lib/security/headers";
import { CABECERA_BANDERAS, cabeceraBanderas } from "./src/lib/qa/banderas";
import { banderasDeProduccion } from "./src/lib/banderas-de-produccion";
import { webV2Enabled } from "./src/lib/flags";
import { reescriturasWebV2 } from "./src/lib/routing/reescrituras-web-v2";

// La interfaz nueva de /m encendida en el build de producción de Vercel (ver
// `src/lib/banderas-de-produccion.ts`). Se aplica al entorno ANTES de todo lo demás: así la
// inlinea el compilador y la cabecera de banderas de más abajo dice la verdad. `env` la repite
// para que llegue al bundle aunque el compilador hubiera leído el entorno antes.
const encendidas = banderasDeProduccion(process.env);
Object.assign(process.env, encendidas);

// Las banderas de la serie Hábito van siempre en `env`, vacías (o sea, apagadas) si nadie las puso:
// Next no reemplaza una variable sin definir, y sin una constante el compilador no puede descartar la
// rama apagada. Solo alcanza donde la pantalla compara `process.env.…` literal alrededor del import.
const BANDERAS_DE_HABITO = [
  "NEXT_PUBLIC_CONSTANCIA",
  "NEXT_PUBLIC_TU_SEMANA",
  "NEXT_PUBLIC_RITUAL_CIERRE",
  "NEXT_PUBLIC_DIA_DE_PAGO",
  "NEXT_PUBLIC_CAPSULAS",
  "NEXT_PUBLIC_RUTA",
];
const habito = Object.fromEntries(BANDERAS_DE_HABITO.map((b) => [b, process.env[b] ?? ""]));

/**
 * CARTERA+ — configuración Next.js
 * Las cabeceras de seguridad se construyen por ambiente en lib/security/headers.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: { ...encendidas, ...habito },
  poweredByHeader: false,
  // Tree-shaking dirigido de librerías con muchos exports: importa solo lo usado
  // en vez del barrel completo (mejora el tamaño de bundle y el cold start).
  experimental: {
    optimizePackageImports: ["recharts", "lucide-react", "@tabler/icons-react", "motion"],
  },
  // exceljs se carga con require de Node en el servidor, sin pasar por Turbopack: su dependencia
  // unzipper (>= 0.12.5, la versión sin el Zip Slip) tiene un require opcional de
  // `@aws-sdk/client-s3` para abrir zips desde S3, que no usamos y que Turbopack no puede
  // resolver al empaquetar. Externo, ese require solo correría si alguien llamara a Open.s3_v3.
  serverExternalPackages: ["exceljs"],
  // typedRoutes se habilitará cuando el set de rutas se estabilice (las rutas de
  // navegación con anclas #seccion son strings dinámicos en F0).
  // Con la web v2, `/suscripcion` se sirve desde su versión con el armazón nuevo. `beforeFiles`
  // porque la página de siempre existe y, si no, ganaría ella. Apagada, la lista está vacía.
  async rewrites() {
    return { beforeFiles: reescriturasWebV2(webV2Enabled()), afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          ...buildSecurityHeaders(),
          // Con qué banderas de INTERFAZ se compiló este build. Se evalúa AQUÍ, en el proceso
          // del build, que es el único que lo sabe: `next start` ya no puede cambiarlo, y el
          // bundle no lo dice (Turbopack pliega la comparación y el valor no deja rastro).
          // Lo lee quien captura, para que dos snapshots con banderas distintas no se comparen
          // como si midieran lo mismo. Ver `src/lib/qa/banderas.ts`.
          { key: CABECERA_BANDERAS, value: cabeceraBanderas() },
        ],
      },
    ];
  },
};

// withSentryConfig sube source maps solo si hay SENTRY_AUTH_TOKEN (CI/Vercel);
// sin él, no falla el build — solo omite la subida. silent en CI.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  silent: !process.env.CI,
  widenClientFileUpload: true,
});
