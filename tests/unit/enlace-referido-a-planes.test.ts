import { beforeEach, describe, expect, it, vi } from "vitest";

const redirect = vi.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`);
});
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url) }));
vi.mock("@/components/auth/auth-shell", () => ({ AuthShell: () => null }));
vi.mock("@/components/auth/google-button", () => ({ GoogleButton: () => null }));
vi.mock("@/components/auth/signup-form", () => ({ SignupForm: () => null }));

import SignupPage from "@/app/(auth)/signup/page";
import { referralUrl } from "@/lib/referrals/code";

const abrir = (params: Record<string, string>) =>
  SignupPage({ searchParams: Promise.resolve(params) });

describe("el enlace de quien refiere lleva a los planes", () => {
  beforeEach(() => {
    redirect.mockClear();
  });

  it("el enlace que se comparte termina en /empezar", async () => {
    const { pathname, searchParams } = new URL(referralUrl("https://x.io", "ABCD2345"));
    expect(pathname).toBe("/signup");
    await expect(abrir(Object.fromEntries(searchParams))).rejects.toThrow("REDIRECT:/empezar");
  });

  it("conserva el plan elegido", async () => {
    await expect(abrir({ ref: "ABCD2345", plan: "pro" })).rejects.toThrow(
      "REDIRECT:/empezar?plan=pro",
    );
  });

  it("una invitación al hogar se queda en el registro", async () => {
    await abrir({ ref: "ABCD2345", next: "/invitacion/aceptar?token=x" });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("sin código, o con uno que no tiene forma de código, no redirige", async () => {
    await abrir({});
    await abrir({ ref: "<script>" });
    expect(redirect).not.toHaveBeenCalled();
  });
});
