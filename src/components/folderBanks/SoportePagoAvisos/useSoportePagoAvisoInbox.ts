import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { sessionBranchId } from "@/utils/sesion";
import {
  SOPORTE_PAGO_AVISO_EVENT,
  listarAvisosSoportePago,
  marcarAvisoSoportePagoVisto,
  esAvisoIndividual,
  type SoportePagoAviso,
} from "./soportePagoAviso";

// Evita que un clic que venía para otra cosa cierre el aviso apenas aparece
export const DISMISS_GUARD_MS = 400;

type AvisoListener = (aviso: SoportePagoAviso) => void;

interface AvisoSource {
  on(event: string, listener: AvisoListener): unknown;
  off(event: string, listener: AvisoListener): unknown;
}

// Cola de avisos: llegan por socket (en vivo) y al abrir ACO (los no vistos); se muestran de uno en uno.
export function useSoportePagoAvisoInbox(socket: AvisoSource) {
  const queue = ref<SoportePagoAviso[]>([]);
  const handled = new Set<string>();
  let shownAt = 0;

  function enqueue(aviso: SoportePagoAviso) {
    const id = String(aviso.aviso_id);
    if (handled.has(id) || Number(aviso.branch_id) !== Number(sessionBranchId())) return;
    if (queue.value.some((queued) => String(queued.aviso_id) === id)) return;
    if (!queue.value.length) shownAt = Date.now();
    // "Solicitud modificada" y los avisos de expediente van primero (se ven solos, nunca en la tabla)
    if (esAvisoIndividual(aviso.tipo)) {
      const posicion = queue.value.findIndex((queued) => !esAvisoIndividual(queued.tipo));
      if (posicion === 0) shownAt = Date.now();
      if (posicion >= 0) {
        queue.value.splice(posicion, 0, aviso);
        return;
      }
    }
    queue.value.push(aviso);
  }

  onMounted(async () => {
    socket.on(SOPORTE_PAGO_AVISO_EVENT, enqueue);
    try {
      (await listarAvisosSoportePago()).forEach(enqueue);
    } catch {
      // Los no vistos quedan guardados y vuelven a salir la próxima vez que se abra ACO.
    }
  });

  onBeforeUnmount(() => socket.off(SOPORTE_PAGO_AVISO_EVENT, enqueue));

  function dismiss(): SoportePagoAviso | null {
    const [aviso] = queue.value;
    if (!aviso || Date.now() - shownAt < DISMISS_GUARD_MS) return null;
    handled.add(String(aviso.aviso_id));
    queue.value = queue.value.slice(1);
    shownAt = Date.now();
    marcarAvisoSoportePagoVisto(aviso.aviso_id).catch(() => {
      // Si falla, el aviso vuelve a salir la próxima vez que se abra ACO.
    });
    return aviso;
  }

  // "Ver más tarde": lo quita por ahora sin marcarlo visto (vuelve a salir la próxima vez que se abra ACO)
  function postpone(): SoportePagoAviso | null {
    const [aviso] = queue.value;
    if (!aviso || Date.now() - shownAt < DISMISS_GUARD_MS) return null;
    handled.add(String(aviso.aviso_id));
    queue.value = queue.value.slice(1);
    shownAt = Date.now();
    return aviso;
  }

  // varios avisos (tabla): "Cerrar" los deja todos vistos
  function dismissAll(): SoportePagoAviso[] {
    if (!queue.value.length || Date.now() - shownAt < DISMISS_GUARD_MS) return [];
    const todos = queue.value;
    todos.forEach((aviso) => {
      handled.add(String(aviso.aviso_id));
      marcarAvisoSoportePagoVisto(aviso.aviso_id).catch(() => {
        // Si falla, el aviso vuelve a salir la próxima vez que se abra ACO.
      });
    });
    queue.value = [];
    return todos;
  }

  return {
    current: computed(() => queue.value[0] ?? null),
    avisos: computed(() => queue.value),
    pendientes: computed(() => queue.value.length),
    dismiss,
    dismissAll,
    postpone,
  };
}
