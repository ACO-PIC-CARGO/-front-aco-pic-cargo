// Cybersource Flex Microform: los campos de número de tarjeta y CVV son iframes de Cybersource
// dibujados dentro de nuestra pantalla (sin salir de ACO). La tarjeta nunca llega a nuestro servidor:
// Microform devuelve un token temporal (transient token) que el backend usa para cobrar.

const BUNDLE_PATH = "/microform/bundle/v2.0/flex-microform.min.js";

export interface MicroformField {
  load: (selector: string | HTMLElement) => void;
  on: (event: string, handler: (data: unknown) => void) => void;
  clear?: () => void;
  unload?: () => void;
}

export interface Microform {
  createField: (type: "number" | "securityCode", options?: Record<string, unknown>) => MicroformField;
  createToken: (
    options: { expirationMonth: string; expirationYear: string },
    callback: (error: MicroformError | null, token: string) => void,
  ) => void;
}

export interface MicroformError {
  reason?: string;
  message?: string;
  details?: { location?: string; message?: string }[];
}

interface FlexInstance {
  microform: (...args: unknown[]) => Microform;
}

declare global {
  interface Window {
    Flex?: new (captureContext: string) => FlexInstance;
  }
}

export interface ClientLibrary {
  url: string;
  integrity: string | null;
}

const decodeSegment = (segment: string) => {
  const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
};

/** Reads from the capture context (JWT) which Microform script to load and its integrity hash. */
export const clientLibraryOf = (captureContext: string): ClientLibrary => {
  const [, payload] = captureContext.split(".");
  if (!payload) throw new Error("Invalid capture context");
  const claims = decodeSegment(payload);
  const data = claims?.ctx?.[0]?.data ?? {};
  if (typeof data.clientLibrary === "string" && data.clientLibrary.startsWith("https://")) {
    return { url: data.clientLibrary, integrity: data.clientLibraryIntegrity ?? null };
  }
  const origin = claims?.flx?.origin;
  if (typeof origin === "string" && origin.startsWith("https://")) return { url: `${origin}${BUNDLE_PATH}`, integrity: null };
  throw new Error("The capture context has no Microform library");
};

const loading = new Map<string, Promise<void>>();

const loadScript = ({ url, integrity }: ClientLibrary) => {
  const pending = loading.get(url);
  if (pending) return pending;
  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    if (integrity) {
      script.integrity = integrity;
      script.crossOrigin = "anonymous";
    }
    script.onload = () => resolve();
    script.onerror = () => {
      loading.delete(url);
      script.remove();
      reject(new Error("Microform script failed to load"));
    };
    document.head.appendChild(script);
  });
  loading.set(url, promise);
  return promise;
};

const FIELD_STYLES = {
  input: { "font-size": "16px", "font-family": "Roboto, Arial, sans-serif", color: "#1f2937" },
  ":focus": { color: "#111827" },
  valid: { color: "#15803d" },
  invalid: { color: "#b91c1c" },
};

/** Loads Microform and creates the card form. Older and newer v2 bundles take different arguments. */
export const createMicroform = async (captureContext: string): Promise<Microform> => {
  await loadScript(clientLibraryOf(captureContext));
  if (!window.Flex) throw new Error("Microform is not available");
  const flex = new window.Flex(captureContext);
  try {
    return flex.microform({ styles: FIELD_STYLES });
  } catch {
    return flex.microform("card", { styles: FIELD_STYLES });
  }
};

/** Turns the card data into a transient token (the card never leaves Cybersource's fields). */
export const createTransientToken = (microform: Microform, expirationMonth: string, expirationYear: string) =>
  new Promise<string>((resolve, reject) => {
    microform.createToken({ expirationMonth, expirationYear }, (error, token) => (error ? reject(error) : resolve(token)));
  });

const FIELD_NAMES: Record<string, string> = {
  number: "el número de tarjeta",
  securityCode: "el código de seguridad (CVV)",
  expirationMonth: "el mes de vencimiento",
  expirationYear: "el año de vencimiento",
};

/** A clear message for a Microform error, naming the field that is wrong. */
export const microformErrorMessage = (error: unknown): string => {
  const details = (error as MicroformError)?.details ?? [];
  const fields = details.map((detail) => FIELD_NAMES[detail.location ?? ""]).filter(Boolean);
  if (fields.length) return `Revisa ${fields.join(" y ")}.`;
  if ((error as MicroformError)?.reason === "CREATE_TOKEN_TIMEOUT") return "El banco tardó demasiado en responder. Intenta de nuevo.";
  return "No pudimos leer los datos de la tarjeta. Revísalos e intenta de nuevo.";
};
