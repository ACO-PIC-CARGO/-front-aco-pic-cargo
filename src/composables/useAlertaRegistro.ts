// Registro de alertas (GERENCIA > REPORTES > ALERTAS ENVIADAS): cada aviso emergente anota cuándo se le mostró al
// usuario (con la captura PNG de lo que vio) y qué botón pulsó dentro del aviso (Ver más tarde, Cerrar, la X...).
// Vale para todos los avisos, tengan o no destinatarios configurados. Nunca interrumpe el aviso: si algo falla, se
// pierde el registro, no el aviso.
import { nextTick, onBeforeUnmount, watch, type Ref } from "vue";
import axios from "axios";
import { getFontEmbedCSS, toBlob } from "html-to-image";

export type AlertaTipo =
  | "COTIZACION"
  | "COTIZACION_ADUANA"
  | "SOPORTE_PAGO"
  | "TAREA"
  | "COTIZACION_BOT"
  | "COTIZACION_CALCULADORA";

export interface AlertaInfo {
  /** evento de socket con que llegó el aviso (p. ej. "aviso-soporte-pago") */
  evento: string;
  tipo: AlertaTipo;
  /** identifica el aviso (mismo valor que anota el servidor al enviarlo, para juntar enviado / mostrado / acción) */
  clave: string | null;
  titulo: string | null;
  datos?: unknown;
  /** avisos que se repiten con la misma clave (p. ej. cada cambio de una tarea): cada instancia se anota aparte */
  instancia?: number;
}

// la animación de apertura del diálogo termina antes de tomar la foto
const ESPERA_ANIMACION_MS = 450;
const MAX_ACCION = 40;

const vacio = (valor: unknown) => valor === null || valor === undefined || valor === "";
type Aviso = Record<string, unknown>;

/**
 * Misma clave y título que arma el servidor (Backend-Aco src/libs/alertLog.ts) con el aviso tal como llegó.
 * @param lista avisos que se ven juntos (tabla / lista del popup): se guardan todos en datos.lista, porque la imagen
 * solo muestra los visibles; cada vez que cambia cuántos son se anota de nuevo
 */
export function infoDeAviso(evento: string, tipo: AlertaTipo, aviso: unknown, lista?: unknown[]): AlertaInfo {
  const a = (aviso ?? {}) as Aviso;
  const id = [a.notification_id, a.aviso_id, a.codigo, a.id, a.id_cotizacion, a.nro_cotizacion].find((valor) => !vacio(valor));
  const titulo =
    [a.titulo, a.title, a.mensaje].find((valor) => !vacio(valor)) ??
    [a.quote ?? a.quote_code ?? a.nro_cotizacion ?? a.codigo, a.cliente ?? a.client_name ?? a.consignatario]
      .filter((valor) => !vacio(valor))
      .join(" · ");
  return {
    evento,
    tipo,
    clave: vacio(id) ? null : `${tipo}:${String(id)}`,
    titulo: vacio(titulo) ? null : String(titulo).slice(0, 500),
    datos: lista && lista.length > 1 ? { ...a, lista } : aviso,
    ...(lista && lista.length > 1 ? { instancia: lista.length } : {}),
  };
}

/** Texto del botón pulsado (o su aria-label / title si es solo un icono). */
export function accionDeBoton(boton: Element): string | null {
  const texto =
    boton.getAttribute("aria-label") || (boton.textContent ?? "").replace(/\s+/g, " ").trim() || boton.getAttribute("title") || "";
  return texto ? texto.slice(0, MAX_ACCION).toUpperCase() : null;
}

// espera a que termine la animación de apertura (como mucho 1,5 s)
async function esperarAnimaciones(elemento: HTMLElement) {
  const animaciones = elemento.getAnimations?.({ subtree: true }) ?? [];
  if (!animaciones.length) return;
  await Promise.race([
    Promise.allSettled(animaciones.map((animacion) => animacion.finished)),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
}

// Los íconos (mdi) se dibujan en ::before con la fuente "Material Design Icons": html-to-image solo incrusta las
// fuentes que ve en los elementos, no en los pseudo-elementos, y sin ella los íconos salen como cuadraditos.
// Se arma su @font-face con la fuente en data URL una sola vez.
let cssIconos: Promise<string> | null = null;
const comoDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result));
    lector.onerror = () => reject(lector.error);
    lector.readAsDataURL(blob);
  });
async function armarCssIconos(): Promise<string> {
  for (const hoja of Array.from(document.styleSheets)) {
    let reglas: CSSRuleList;
    try {
      reglas = hoja.cssRules;
    } catch {
      continue; // hoja de otro dominio
    }
    for (const regla of Array.from(reglas)) {
      if (!(regla instanceof CSSFontFaceRule)) continue;
      if (!/Material Design Icons/i.test(regla.style.getPropertyValue("font-family"))) continue;
      const src = regla.style.getPropertyValue("src");
      const archivo = src.match(/url\(["']?([^"')]+\.woff2[^"')]*)["']?\)/)?.[1] ?? src.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
      if (!archivo) continue;
      const respuesta = await fetch(new URL(archivo, hoja.href ?? document.baseURI).href);
      if (!respuesta.ok) continue;
      const formato = /\.woff2/i.test(archivo) ? "woff2" : /\.woff/i.test(archivo) ? "woff" : "truetype";
      return `@font-face{font-family:"Material Design Icons";src:url(${await comoDataUrl(await respuesta.blob())}) format("${formato}");font-weight:normal;font-style:normal;}`;
    }
  }
  return "";
}
function fuenteIconos(): Promise<string> {
  cssIconos ??= armarCssIconos().catch(() => "");
  return cssIconos;
}

/**
 * Foto PNG del aviso tal como se ve. El contenedor de un diálogo está posicionado en pantalla (fixed / absolute,
 * desplazado y con transform): en la copia que se fotografía se le quita eso, si no el aviso sale corrido o en blanco.
 */
export async function capturar(elemento: HTMLElement | null): Promise<Blob | null> {
  if (!elemento) return null;
  try {
    await esperarAnimaciones(elemento);
    const ancho = Math.ceil(elemento.getBoundingClientRect().width);
    const alto = Math.ceil(Math.max(elemento.getBoundingClientRect().height, elemento.scrollHeight));
    if (!ancho || !alto) return null;
    const fuentes = (await getFontEmbedCSS(elemento).catch(() => "")) + (await fuenteIconos());
    return await toBlob(elemento, {
      fontEmbedCSS: fuentes,
      pixelRatio: 1,
      backgroundColor: "#ffffff",
      width: ancho,
      height: alto,
      style: {
        position: "static",
        inset: "auto",
        top: "0",
        left: "0",
        right: "auto",
        bottom: "auto",
        margin: "0",
        transform: "none",
        translate: "none",
        opacity: "1",
        width: `${ancho}px`,
        height: `${alto}px`,
        maxHeight: "none",
        maxWidth: "none",
      },
    });
  } catch {
    return null;
  }
}

function cabecerasSesion(): Record<string, string> {
  const cabeceras: Record<string, string> = {};
  const token = sessionStorage.getItem("auth-token");
  if (token) cabeceras["auth-token"] = token;
  try {
    const [usuario] = JSON.parse(sessionStorage.getItem("dataUser") ?? "[]") as { id_branch?: number | string; users?: number | string }[];
    if (usuario?.id_branch) cabeceras["X-Branch-ID"] = String(usuario.id_branch);
    if (usuario?.users) cabeceras["X-User-ID"] = String(usuario.users);
  } catch {
    /* sin sesión: el servidor rechaza el registro */
  }
  return cabeceras;
}

/** Envía el registro (en segundo plano: nunca lanza error). */
export async function enviarRegistroAlerta(
  info: AlertaInfo,
  momento: "MOSTRADO" | "ACCION",
  accion: string | null,
  captura: Blob | null,
): Promise<void> {
  const form = new FormData();
  form.append("evento", info.evento);
  form.append("tipo", info.tipo);
  if (info.clave) form.append("clave", info.clave);
  if (info.titulo) form.append("titulo", info.titulo);
  form.append("momento", momento);
  if (accion) form.append("accion", accion);
  if (info.datos !== undefined) {
    try {
      form.append("datos", JSON.stringify(info.datos));
    } catch {
      /* datos no serializables: se omiten */
    }
  }
  if (captura) form.append("captura", captura, "captura.png");
  try {
    // axios simple (no el de la app): un fallo del registro no debe mostrar mensajes al usuario
    await axios.post(`${import.meta.env.VITE_URL_MAIN}alertas_registro`, form, { headers: cabecerasSesion() });
  } catch {
    /* el registro no debe molestar al usuario */
  }
}

type ElementoRef = Ref<HTMLElement | { $el?: HTMLElement } | null | undefined>;
const elementoDe = (valor: HTMLElement | { $el?: HTMLElement } | null | undefined): HTMLElement | null =>
  valor instanceof HTMLElement ? valor : (valor?.$el ?? null);

/**
 * Anota el aviso que se está mostrando: MOSTRADO al aparecer (con su foto) y ACCION por cada botón que se pulse dentro.
 * @param elemento contenedor del aviso (lo que se fotografía y donde se escuchan los clics)
 * @param info aviso que se está mostrando (null: no hay aviso)
 */
export function useAlertaRegistro(elemento: ElementoRef, info: Ref<AlertaInfo | null>) {
  const mostrados = new Set<string>();
  const capturas = new Map<string, Promise<Blob | null>>();
  const claveDe = (aviso: AlertaInfo) => `${aviso.clave ?? `${aviso.tipo}:${aviso.titulo ?? ""}`}#${aviso.instancia ?? 0}`;

  watch(
    info,
    async (aviso) => {
      if (!aviso) return;
      const clave = claveDe(aviso);
      if (mostrados.has(clave)) return;
      mostrados.add(clave);
      await nextTick();
      const foto = new Promise<Blob | null>((resolve) =>
        setTimeout(() => resolve(capturar(elementoDe(elemento.value))), ESPERA_ANIMACION_MS),
      );
      capturas.set(clave, foto);
      void enviarRegistroAlerta(aviso, "MOSTRADO", null, await foto);
    },
    { immediate: true },
  );

  function alPulsar(evento: Event) {
    const aviso = info.value;
    const boton = (evento.target as Element | null)?.closest?.("button, a, [role='button']");
    if (!aviso || !boton || boton.hasAttribute("disabled")) return;
    const accion = accionDeBoton(boton);
    // la foto es la del aviso tal como se mostró (al pulsar, el aviso se cierra enseguida)
    const foto = capturas.get(claveDe(aviso)) ?? Promise.resolve(null);
    void foto.then((blob) => enviarRegistroAlerta(aviso, "ACCION", accion, blob));
  }

  let escuchando: HTMLElement | null = null;
  watch(
    () => elementoDe(elemento.value),
    (nuevo) => {
      escuchando?.removeEventListener("click", alPulsar, true);
      escuchando = nuevo;
      escuchando?.addEventListener("click", alPulsar, true);
    },
    { immediate: true },
  );
  onBeforeUnmount(() => escuchando?.removeEventListener("click", alPulsar, true));
}
