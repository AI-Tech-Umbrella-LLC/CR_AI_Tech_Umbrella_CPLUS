#!/usr/bin/env node
/**
 * ¿El release trae los pagos por notificación? Lee lo que Gradle ya armó (el manifiesto final, las
 * clases y BuildConfig del release) y falla si no es lo que se esperaba.
 *
 *   node scripts/revisar-avisos.mjs sin   # el release de siempre: no puede quedar nada
 *   node scripts/revisar-avisos.mjs con   # armado con -Pavisos=true: tiene que estar todo
 *
 * Antes hay que correr, en android/: ./gradlew :app:processReleaseManifest :app:compileReleaseJavaWithJavac
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const modo = process.argv[2];
if (modo !== "sin" && modo !== "con") {
  console.error("Uso: node scripts/revisar-avisos.mjs sin|con");
  process.exit(2);
}

const BUILD = join(dirname(fileURLToPath(import.meta.url)), "../android/app/build");

/** Todos los archivos de una carpeta. Si no existe, el build no corrió: eso no es un «no está». */
function archivos(carpeta) {
  const raiz = join(BUILD, carpeta);
  if (!existsSync(raiz)) {
    console.error(`Falta ${raiz}: corré antes las tareas de Gradle del release.`);
    process.exit(2);
  }
  return readdirSync(raiz, { recursive: true })
    .map(String)
    .filter((f) => statSync(join(raiz, f)).isFile())
    .map((f) => ({
      ruta: f.replaceAll("\\", "/"),
      leer: () => readFileSync(join(raiz, f), "utf8"),
    }));
}

const manifiestos = archivos("intermediates/merged_manifests/release").filter((f) =>
  f.ruta.endsWith("AndroidManifest.xml"),
);
if (manifiestos.length !== 1) {
  console.error(`Se esperaba un manifiesto final y hay ${manifiestos.length}.`);
  process.exit(2);
}
const manifiesto = manifiestos[0].leer();
const consultas = (manifiesto.match(/<queries>[\s\S]*?<\/queries>/g) ?? []).join("\n");
const clases = archivos("intermediates/javac/release").map((f) => f.ruta);
const buildConfig = archivos("generated/source/buildConfig/release")
  .map((f) => f.leer())
  .join("\n");
if (
  !clases.some((c) => c.endsWith("/MainActivity.class")) ||
  !manifiesto.includes("MainActivity")
) {
  console.error("Eso no parece el release de la app: falta MainActivity.");
  process.exit(2);
}

const PIEZAS = {
  "permiso BIND_NOTIFICATION_LISTENER_SERVICE": manifiesto.includes(
    "BIND_NOTIFICATION_LISTENER_SERVICE",
  ),
  "servicio que lee notificaciones": manifiesto.includes(".avisos.AvisosListener"),
  "trabajo de envío": manifiesto.includes(".avisos.AvisosJob"),
  "consulta de las apps que se pueden abrir": consultas.includes(
    "android.intent.category.LAUNCHER",
  ),
  "consulta de las apps de mensajes": consultas.includes("SMS_DELIVER"),
  "clases y plugin": clases.some((c) => c.includes("/cartera/avisos/")),
  "datos de BuildConfig": buildConfig.includes("AVISOS_"),
};

const debeEstar = modo === "con";
const mal = Object.entries(PIEZAS).filter(([, esta]) => esta !== debeEstar);
for (const [pieza, esta] of Object.entries(PIEZAS))
  console.log(`${esta ? "está   " : "no está"}  ${pieza}`);
if (mal.length > 0) {
  const que = mal.map(([pieza]) => pieza).join(", ");
  console.error(
    debeEstar
      ? `::error::El release con -Pavisos=true no trae: ${que}.`
      : `::error::El release sin -Pavisos=true trae pagos por notificación: ${que}. Google Play lo revisaría.`,
  );
  process.exit(1);
}
console.log(
  debeEstar
    ? "El release con la propiedad lo trae todo."
    : "El release sin la propiedad está limpio.",
);
