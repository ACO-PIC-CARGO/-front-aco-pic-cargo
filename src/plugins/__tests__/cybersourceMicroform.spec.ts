import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const base64Url = (value: unknown) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const contextWith = (claims: unknown) => `${base64Url({ alg: "RS256" })}.${base64Url(claims)}.firma`;

const LIBRARY = "https://testflex.cybersource.com/microform/bundle/v2.4/flex-microform.min.js";
const CONTEXT = contextWith({ ctx: [{ data: { clientLibrary: LIBRARY, clientLibraryIntegrity: "sha256-abc" } }] });

const loadPlugin = () => import("@/plugins/cybersourceMicroform");

describe("clientLibraryOf", () => {
  test("reads the Microform script and its integrity from the capture context", async () => {
    const { clientLibraryOf } = await loadPlugin();
    expect(clientLibraryOf(CONTEXT)).toEqual({ url: LIBRARY, integrity: "sha256-abc" });
  });

  test("falls back to the Flex origin of older capture contexts", async () => {
    const { clientLibraryOf } = await loadPlugin();
    expect(clientLibraryOf(contextWith({ flx: { origin: "https://flex.cybersource.com" } }))).toEqual({
      url: "https://flex.cybersource.com/microform/bundle/v2.0/flex-microform.min.js",
      integrity: null,
    });
  });

  test("refuses a context without an https library", async () => {
    const { clientLibraryOf } = await loadPlugin();
    expect(() => clientLibraryOf(contextWith({ ctx: [{ data: { clientLibrary: "http://evil.test/x.js" } }] }))).toThrow();
    expect(() => clientLibraryOf("not-a-jwt")).toThrow();
  });
});

describe("createMicroform", () => {
  let appended: HTMLScriptElement[];

  beforeEach(() => {
    vi.resetModules();
    appended = [];
    vi.spyOn(document.head, "appendChild").mockImplementation(<T extends Node>(node: T) => {
      appended.push(node as unknown as HTMLScriptElement);
      queueMicrotask(() => (node as unknown as HTMLScriptElement).onload?.(new Event("load")));
      return node;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete window.Flex;
  });

  test("loads the script once with its integrity and builds the card form", async () => {
    const microform = { createField: vi.fn(), createToken: vi.fn() };
    const flex = { microform: vi.fn(() => microform) };
    window.Flex = vi.fn(function () {
      return flex;
    }) as unknown as typeof window.Flex;
    const { createMicroform } = await loadPlugin();

    expect(await createMicroform(CONTEXT)).toBe(microform);
    await createMicroform(CONTEXT);

    expect(appended).toHaveLength(1);
    expect(appended[0]!.src).toBe(LIBRARY);
    expect(appended[0]!.integrity).toBe("sha256-abc");
    expect(appended[0]!.crossOrigin).toBe("anonymous");
    expect(window.Flex).toHaveBeenCalledWith(CONTEXT);
  });

  test("uses the newer (type, options) call when the older one throws", async () => {
    const microform = { createField: vi.fn(), createToken: vi.fn() };
    const flex = {
      microform: vi.fn((first: unknown) => {
        if (typeof first !== "string") throw new Error("type required");
        return microform;
      }),
    };
    window.Flex = vi.fn(function () {
      return flex;
    }) as unknown as typeof window.Flex;
    const { createMicroform } = await loadPlugin();

    expect(await createMicroform(CONTEXT)).toBe(microform);
    expect(flex.microform).toHaveBeenLastCalledWith("card", expect.any(Object));
  });
});

describe("createTransientToken", () => {
  test("resolves the token and rejects Microform errors", async () => {
    const { createTransientToken } = await loadPlugin();
    const ok = { createField: vi.fn(), createToken: vi.fn((_options, callback) => callback(null, "a.b.c")) };
    const bad = { createField: vi.fn(), createToken: vi.fn((_options, callback) => callback({ reason: "CREATE_TOKEN_VALIDATION_FIELDS" }, "")) };

    await expect(createTransientToken(ok, "01", "2030")).resolves.toBe("a.b.c");
    expect(ok.createToken).toHaveBeenCalledWith({ expirationMonth: "01", expirationYear: "2030" }, expect.any(Function));
    await expect(createTransientToken(bad, "01", "2030")).rejects.toMatchObject({ reason: "CREATE_TOKEN_VALIDATION_FIELDS" });
  });
});

describe("microformErrorMessage", () => {
  test("names the wrong fields in plain words", async () => {
    const { microformErrorMessage } = await loadPlugin();
    expect(microformErrorMessage({ details: [{ location: "number" }, { location: "securityCode" }] })).toBe(
      "Revisa el número de tarjeta y el código de seguridad (CVV).",
    );
    expect(microformErrorMessage({ reason: "CREATE_TOKEN_TIMEOUT" })).toBe("El banco tardó demasiado en responder. Intenta de nuevo.");
    expect(microformErrorMessage(null)).toBe("No pudimos leer los datos de la tarjeta. Revísalos e intenta de nuevo.");
  });
});
