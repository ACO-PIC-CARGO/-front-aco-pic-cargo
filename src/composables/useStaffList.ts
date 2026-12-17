import { ref } from "vue";
import { request, rowsOf } from "@/utils/request";
import type { EjecutivoCotizacion } from "@/types/cotizacion";

// Trabajadores de la empresa: la misma lista del combo Ejecutivo / Pricing de cotizaciones (cargar_ejecutivo).
// Se guarda aparte de pricingStore.listEjecutivo, que otras pantallas llenan con otras listas.
const staff = ref<{ id: number; nombrecompleto: string }[]>([]);
const loading = ref(false);
const notice = ref("");
let pending: Promise<void> | null = null;

async function fetchStaff(): Promise<void> {
  loading.value = true;
  const answer = await request<EjecutivoCotizacion>({ method: "get", url: "cargar_ejecutivo" });
  const seen = new Set<number>();
  // una persona con varios roles llega repetida
  staff.value = rowsOf(answer).flatMap((row) =>
    row.id && !seen.has(row.id) && seen.add(row.id) ? [{ id: row.id, nombrecompleto: row.nombrecompleto ?? "" }] : [],
  );
  notice.value = staff.value.length ? "" : answer.mensaje || "No pudimos cargar la lista de ejecutivos. Cierra y vuelve a abrir.";
  loading.value = false;
}

export function useStaffList() {
  const load = () => {
    if (staff.value.length) return Promise.resolve();
    pending ??= fetchStaff().finally(() => (pending = null));
    return pending;
  };
  return { staff, loading, notice, load };
}
