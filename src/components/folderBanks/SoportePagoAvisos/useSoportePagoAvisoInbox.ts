import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { sessionBranchId } from "@/utils/sesion";
import { avisosEntrePestanas } from "@/utils/avisosPestanas";
import {
  SOPORTE_PAGO_AVISO_EVENT,
  listarAvisosSoportePago,
  marcarAvisoSoportePagoVisto,
  posponerAvisoSoportePago,
  esAvisoIndividual,
  grupoAviso,
  type SoportePagoAviso,
} from "./soportePagoAviso";

// Evita que un clic que venía para otra cosa cierre el aviso apenas aparece
export const DISMISS_GUARD_MS = 400;
// "Ver más tarde": el aviso vuelve a salir a las 4 horas
export const POSPONER_MS = 4 * 60 * 60 * 1000;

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
    // y los del mismo grupo van seguidos: primero todos los de Tráfico, luego los de Operaciones (o al revés)
    if (esAvisoIndividual(aviso.tipo)) {
      const ultimo = queue.value.map((queued) => grupoAviso(queued.tipo)).lastIndexOf(grupoAviso(aviso.tipo));
      if (ultimo >= 0) {
        queue.value.splice(ultimo + 1, 0, aviso);
        return;
      }
      const posicion = queue.value.findIndex((queued) => !esAvisoIndividual(queued.tipo));
      if (posicion === 0) shownAt = Date.now();
      if (posicion >= 0) {
        queue.value.splice(posicion, 0, aviso);
        return;
      }
    }
    queue.value.push(aviso);
  }

  function quitar(id: string) {
    handled.add(id);
    if (String(queue.value[0]?.aviso_id) === id) shownAt = Date.now();
    queue.value = queue.value.filter((queued) => String(queued.aviso_id) !== id);
  }
  // otra pestaña de ACO: no repetir lo que ya muestra; lo que se atiende allá se quita aquí
  const pestanas = avisosEntrePestanas(SOPORTE_PAGO_AVISO_EVENT, () => queue.value.map((queued) => String(queued.aviso_id)), quitar);

  // pendientes guardados (no vistos y no pospuestos), menos los que otra pestaña ya muestra
  async function cargarPendientes(solo?: string) {
    try {
      const otras = await pestanas.enOtrasPestanas();
      (await listarAvisosSoportePago())
        .filter((aviso) => (!solo || String(aviso.aviso_id) === solo) && !otras.has(String(aviso.aviso_id)))
        .forEach(enqueue);
    } catch {
      // Los no vistos quedan guardados y vuelven a salir la próxima vez que se abra ACO.
    }
  }

  // "Ver más tarde" en esta pestaña: a las 4 horas el aviso vuelve a salir si sigue pendiente
  const temporizadores = new Set<ReturnType<typeof setTimeout>>();
  function volverAMostrar(id: string) {
    const temporizador = setTimeout(() => {
      temporizadores.delete(temporizador);
      handled.delete(id);
      void cargarPendientes(id);
    }, POSPONER_MS + 5000);
    temporizadores.add(temporizador);
  }

  onMounted(async () => {
    socket.on(SOPORTE_PAGO_AVISO_EVENT, enqueue);
    await cargarPendientes();
  });

  onBeforeUnmount(() => {
    socket.off(SOPORTE_PAGO_AVISO_EVENT, enqueue);
    pestanas.cerrar();
    temporizadores.forEach(clearTimeout);
  });

  function dismiss(): SoportePagoAviso | null {
    const [aviso] = queue.value;
    if (!aviso || Date.now() - shownAt < DISMISS_GUARD_MS) return null;
    handled.add(String(aviso.aviso_id));
    queue.value = queue.value.slice(1);
    shownAt = Date.now();
    pestanas.atendido(aviso.aviso_id);
    marcarAvisoSoportePagoVisto(aviso.aviso_id).catch(() => {
      // Si falla, el aviso vuelve a salir la próxima vez que se abra ACO.
    });
    return aviso;
  }

  // "Ver más tarde": lo quita sin marcarlo visto y queda pospuesto 4 horas (en todas las pestañas y al recargar)
  function postpone(): SoportePagoAviso | null {
    const [aviso] = queue.value;
    if (!aviso || Date.now() - shownAt < DISMISS_GUARD_MS) return null;
    const id = String(aviso.aviso_id);
    handled.add(id);
    queue.value = queue.value.slice(1);
    shownAt = Date.now();
    pestanas.atendido(id);
    posponerAvisoSoportePago(aviso.aviso_id).catch(() => {
      // si falla, sale de nuevo al recargar ACO (como antes)
    });
    volverAMostrar(id);
    return aviso;
  }

  // avisos del grupo que se está mostrando
  const delGrupo = computed(() => {
    const [primero] = queue.value;
    return primero ? queue.value.filter((queued) => grupoAviso(queued.tipo) === grupoAviso(primero.tipo)) : [];
  });

  // varios avisos (tabla): "Cerrar" deja vistos los que se ven en ella
  function dismissAll(): SoportePagoAviso[] {
    if (!queue.value.length || Date.now() - shownAt < DISMISS_GUARD_MS) return [];
    const todos = delGrupo.value;
    pestanas.atendido(...todos.map((aviso) => aviso.aviso_id));
    todos.forEach((aviso) => {
      handled.add(String(aviso.aviso_id));
      marcarAvisoSoportePagoVisto(aviso.aviso_id).catch(() => {
        // Si falla, el aviso vuelve a salir la próxima vez que se abra ACO.
      });
    });
    queue.value = queue.value.filter((queued) => !todos.includes(queued));
    shownAt = Date.now();
    return todos;
  }

  return {
    current: computed(() => queue.value[0] ?? null),
    avisos: delGrupo,
    pendientes: computed(() => delGrupo.value.length),
    dismiss,
    dismissAll,
    postpone,
  };
}
