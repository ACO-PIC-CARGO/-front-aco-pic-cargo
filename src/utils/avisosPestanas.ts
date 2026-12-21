// Avisos emergentes con varias pestañas de ACO abiertas: una pestaña nueva (o duplicada) no vuelve a mostrar los
// avisos que otra pestaña ya tiene en pantalla, y lo que se atiende en una (Cerrar, Ver más tarde, Ver...) se quita
// de las demás. Sin BroadcastChannel (navegador muy antiguo) cada pestaña sigue funcionando sola, como antes.
const CANAL = "aco-avisos";
// tiempo que la pestaña nueva espera la respuesta de las demás antes de mostrar sus pendientes
export const ESPERA_RESPUESTA_MS = 300;

type Mensaje =
  | { tipo: "pregunta"; ambito: string; id: string }
  | { tipo: "respuesta"; ambito: string; id: string; claves: string[] }
  | { tipo: "atendido"; ambito: string; claves: string[] };

export interface AvisosPestanas {
  /** claves que alguna otra pestaña abierta tiene en pantalla o en cola */
  enOtrasPestanas(): Promise<Set<string>>;
  /** avisa a las demás pestañas que estos avisos ya se atendieron aquí */
  atendido(...claves: (string | number)[]): void;
  cerrar(): void;
}

/**
 * @param ambito tipo de aviso (cada buzón el suyo)
 * @param enPantalla claves que esta pestaña tiene en pantalla o en cola
 * @param quitar quita de esta pestaña un aviso que otra ya atendió
 */
export function avisosEntrePestanas(
  ambito: string,
  enPantalla: () => string[],
  quitar: (clave: string) => void,
): AvisosPestanas {
  const canal = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CANAL);
  const esperando = new Map<string, Set<string>>();

  if (canal) {
    canal.onmessage = ({ data }: MessageEvent<Mensaje>) => {
      if (!data || data.ambito !== ambito) return;
      if (data.tipo === "pregunta") {
        canal.postMessage({ tipo: "respuesta", ambito, id: data.id, claves: enPantalla() } satisfies Mensaje);
      } else if (data.tipo === "respuesta") {
        data.claves.forEach((clave) => esperando.get(data.id)?.add(clave));
      } else if (data.tipo === "atendido") {
        data.claves.forEach(quitar);
      }
    };
  }

  return {
    enOtrasPestanas() {
      if (!canal) return Promise.resolve(new Set());
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const claves = new Set<string>();
      esperando.set(id, claves);
      canal.postMessage({ tipo: "pregunta", ambito, id } satisfies Mensaje);
      return new Promise((resolve) =>
        setTimeout(() => {
          esperando.delete(id);
          resolve(claves);
        }, ESPERA_RESPUESTA_MS),
      );
    },
    atendido(...claves) {
      canal?.postMessage({ tipo: "atendido", ambito, claves: claves.map(String) } satisfies Mensaje);
    },
    cerrar() {
      canal?.close();
    },
  };
}
