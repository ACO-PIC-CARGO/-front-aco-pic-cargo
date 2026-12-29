import { beforeEach, describe, expect, test } from "vitest";
import type { RouteLocationNormalized } from "vue-router";
import { createPinia, setActivePinia } from "pinia";
import router from "@/router";
import signedInGuard from "@/router/signedInGuard";

const screen = (requiresAuth: boolean) => ({ matched: [{ meta: { requiresAuth } }] }) as unknown as RouteLocationNormalized;

describe("signedInGuard", () => {
  beforeEach(() => {
    sessionStorage.clear();
    setActivePinia(createPinia());
  });

  test("opens a screen for a tab with its token, its user and its branch", () => {
    sessionStorage.setItem("auth-token", "token");
    sessionStorage.setItem("dataUser", JSON.stringify([{ id: 4, id_branch: 1 }]));
    sessionStorage.setItem("dataBranch", JSON.stringify([{ id: 1 }]));

    expect(signedInGuard(screen(true))).toBeUndefined();
  });

  test("sends a tab with no token to Login", () => {
    sessionStorage.setItem("dataUser", JSON.stringify([{ id: 4, id_branch: 1 }]));

    expect(signedInGuard(screen(true))).toEqual({ name: "Login" });
  });

  test("sends a tab that kept a token but lost its user to Login, as when another tab signed out", () => {
    sessionStorage.setItem("auth-token", "token");

    expect(signedInGuard(screen(true))).toEqual({ name: "Login" });
  });

  test.each([null, "null", "[]"])("sends a tab whose stored branch is %s to Login", (stored) => {
    sessionStorage.setItem("auth-token", "token");
    sessionStorage.setItem("dataUser", JSON.stringify([{ id: 4, id_branch: 1 }]));
    if (stored) sessionStorage.setItem("dataBranch", stored);

    expect(signedInGuard(screen(true))).toEqual({ name: "Login" });
  });

  test("a session closed while the screen downloads goes to Login instead of opening it", async () => {
    sessionStorage.setItem("auth-token", "token");
    sessionStorage.setItem("dataUser", JSON.stringify([{ id: 4, id_branch: 1 }]));
    sessionStorage.setItem("dataBranch", JSON.stringify([{ id: 1 }]));
    const screenOf = (path: string) => router.getRoutes().find((route) => route.path === path && route.components?.default)!.components!;
    const blank = { template: "<div />" };
    screenOf("/").default = blank;
    screenOf("/home").default = blank;
    screenOf("/home/main").default = async () => {
      sessionStorage.clear();
      return blank;
    };

    await router.push({ name: "Main" });

    expect(router.currentRoute.value.name).toBe("Login");
  });

  test("remembers the address so the resumed session goes back to it", () => {
    const destino = { ...screen(true), fullPath: "/registroCobroDesdeSolicitud/SC-000001" } as RouteLocationNormalized;

    expect(signedInGuard(destino)).toEqual({ name: "Login", query: { redirect: "/registroCobroDesdeSolicitud/SC-000001" } });
  });

  test("lets anyone open a screen that needs no session", () => {
    expect(signedInGuard(screen(false))).toBeUndefined();
  });
});
