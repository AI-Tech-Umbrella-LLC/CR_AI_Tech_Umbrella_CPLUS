/**
 * Acceso de `/m` v2 (el mockup `Acceso.dc.html`) con lo que la app tiene hoy: Apple solo en la app
 * de iOS, Google, y correo con contraseña. Lo que hay que demostrar: que es el marcado del mockup,
 * que entra con las acciones de siempre, y que con la bandera apagada no cambia nada.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

const leer = (r: string) => readFileSync(r, "utf8");
const V2 = "src/app/(mobile)/m/components/v2";
const pantalla = leer(`${V2}/acceso-v2.tsx`);
const correo = leer(`${V2}/acceso-con-correo-v2.tsx`);
const vivo = leer("src/app/(mobile)/m/mockup-v2-vivo.css");

describe("Acceso v2", () => {
  it("es el marcado del mockup: la marca y la promesa arriba, las formas de entrar abajo", () => {
    const orden = [
      'className="mk-cp mk-l"',
      "style={{ width: 56, height: 56, fontSize: 25 }}",
      'className="mk-cw"',
      "CARTERA<i>+</i>",
      "Sabé cuánto podés gastar hoy sin descuidar lo que viene.",
      '<MobileAppleButton className="mk-btn mk-ink" />',
      '<MobileGoogleButton className="mk-btn mk-sec" next={next} />',
      "o con tu correo",
      "<AccesoConCorreoV2 next={next} />",
      '<PieLegal voz="vos" className="mk-note mk-c" />',
    ].map((t) => pantalla.indexOf(t));
    expect(orden.every((i) => i > 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
    expect(pantalla).toContain(
      'style={{ flex: 1, justifyContent: "center", alignItems: "flex-start", gap: 14 }}',
    );
    expect(pantalla).toContain('<div className="mk-col" style={{ gap: 10 }}>');
    // La marca: el «+» va derecho y en verde (regla de marca), y es el título de la página.
    expect(pantalla).toMatch(/<h1 className="mk-cw" style=\{\{ margin: 0 \}\}>/);
    expect(pantalla.match(/className="m-[a-z-]+"/g)).toBeNull();
  });

  it("no dibuja lo que la app todavía no tiene: el enlace por correo ni «Entrar con Face ID»", () => {
    const dibujado = (f: string) => f.slice(f.indexOf("return ("));
    expect(dibujado(pantalla) + dibujado(correo)).not.toMatch(/Enviarme un enlace|Face ID/);
  });

  it("lo que la app necesita y el mockup no dibuja queda como enlaces del mockup", () => {
    expect(pantalla).toContain('<Link className="mk-lk" href="/m/reset-password">');
    expect(pantalla).toContain('<Link className="mk-lk" href="/m/signup">');
  });

  it("entra con la acción de siempre y vuelve a /m; el correo no se borra tras un error", () => {
    expect(correo).toContain("useActionState(signInAction, INICIAL)");
    expect(correo).toContain('<input type="hidden" name="next" value={next} />');
    expect(correo).toContain('export function AccesoConCorreoV2({ next = "/m" }');
    expect(correo).toContain('<label className="mk-fld">\n        Correo electrónico');
    expect(correo).toContain('placeholder="nombre@correo.com"');
    expect(correo).toContain('autoComplete="current-password"');
    expect(correo).toMatch(
      /value=\{correo\}\s+onChange=\{\(e\) => setCorreo\(e\.target\.value\)\}/,
    );
    expect(correo).toContain('{entrando ? "Entrando…" : "Entrar"}');
    expect(correo).toContain('role="alert"');
  });

  it("Apple y Google son los botones de siempre, con la piel del mockup", () => {
    const apple = leer("src/app/(mobile)/m/components/mobile-apple-button.tsx");
    const google = leer("src/app/(mobile)/m/components/mobile-google-button.tsx");
    expect(apple).toContain('className = "m-oauth m-oauth-apple"');
    expect(apple).toContain("className={className}");
    // Apple sigue apareciendo solo dentro de la app en iOS.
    expect(apple).toContain('if (!isCapacitor() || capacitorPlatform() !== "ios") return;');
    expect(google).toContain('className = "m-oauth"');
    expect(google.match(/className=\{className\}/g)).toHaveLength(2);
  });

  it("con el shell v2 la entrada es el mockup; con la bandera apagada, la de siempre", () => {
    const pagina = leer("src/app/(mobile)/m/login/page.tsx");
    expect(pagina).toContain(
      "if (mShellV2Enabled()) return <AccesoV2 next={destinoDelAcceso(next)} />;",
    );
    expect(pagina).toContain("Bienvenido de vuelta");
  });

  it("el marco es la ventana: al menos su alto, con el relleno del mockup y el área segura", () => {
    expect(vivo).toMatch(
      /\.m-shell \[data-acceso-v2\] > \.mk-sc \{\s+min-height: 100dvh;[\s\S]+?padding: max\(24px, env\(safe-area-inset-top, 0px\)\) 24px\s+calc\(34px \+ env\(safe-area-inset-bottom, 0px\)\);/,
    );
    expect(vivo).toMatch(/\.m-shell \[data-acceso-v2\] form > \.mk-btn \{\s+width: 100%;/);
  });
});
