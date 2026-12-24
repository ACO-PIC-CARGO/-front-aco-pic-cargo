<script setup lang="ts">
// "Expedientes Asociados" > "Añadir expediente": elegir expedientes del mismo proveedor, sucursal y moneda
// (con conceptos por pagar y sin otra solicitud viva) y sumarlos a la solicitud de pago. Clave de un administrador.
import { computed, ref, watch } from "vue";
import { useDisplay } from "vuetify";
import Swal from "sweetalert2";
import { CONNECTION_ERROR_MESSAGE, notifySuccess, request } from "@/utils/request";
import { askAdminCredentials, PERMISOS_AUTORIZA, withAuthorization } from "@/utils/adminCredentials";
import { shortDate } from "@/utils/dates";

interface ExpedienteDisponible {
  id_master: number;
  expediente: string;
  id_correlativo: number | null;
  correlativo: string | null;
  moneda: string | null;
  monto: number | string;
  monto_pricing: number | string | null;
  ganancia: number | string | null;
  fecha_disponibilidad: string | null;
  /** estaba en una solicitud rechazada: al añadirlo, esa pasa a eliminada */
  solicitud_rechazada: string | null;
}

const props = defineProps<{
  idSolicitud: number;
  proveedor: string;
  moneda: string;
  /** monto actual de la solicitud (para mostrar el nuevo total) */
  montoActual: number;
}>();
const abierto = defineModel<boolean>({ default: false });
const emit = defineEmits<{ agregado: [] }>();
const { smAndDown } = useDisplay();

const disponibles = ref<ExpedienteDisponible[]>([]);
const seleccion = ref<string[]>([]);
const buscar = ref("");
const comentario = ref("");
const cargando = ref(false);
const guardando = ref(false);
const error = ref("");

const clave = (e: ExpedienteDisponible) => `${e.id_master}-${e.id_correlativo ?? ""}`;
const filas = computed(() => disponibles.value.map((e) => ({ ...e, clave: clave(e) })));
const elegidos = computed(() => filas.value.filter((e) => seleccion.value.includes(e.clave)));
const num = (v: number | string | null | undefined) => Number(v ?? 0) || 0;
const formato = (v: number | string | null | undefined, moneda = props.moneda) =>
  `${num(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${moneda}`.trim();
const sumaElegidos = computed(() => Math.round(elegidos.value.reduce((a, e) => a + num(e.monto), 0) * 100) / 100);
const nuevoTotal = computed(() => Math.round((props.montoActual + sumaElegidos.value) * 100) / 100);

const headers = [
  { title: "Expediente", key: "expediente" },
  { title: "Disponibilidad", key: "fecha_disponibilidad" },
  { title: "Monto según Operaciones", key: "monto", align: "end" as const },
  { title: "Monto según Pricing", key: "monto_pricing", align: "end" as const },
  { title: "Ganancia del Expediente", key: "ganancia", align: "end" as const },
];

async function cargar() {
  disponibles.value = [];
  seleccion.value = [];
  buscar.value = "";
  comentario.value = "";
  error.value = "";
  cargando.value = true;
  const response = await request<ExpedienteDisponible>({
    method: "get",
    url: import.meta.env.VITE_URL_MAIN + "solicitud_pago_expedientes_disponibles/" + props.idSolicitud,
  });
  cargando.value = false;
  if (!response.estadoflag) {
    error.value = response.mensaje || "No pudimos cargar los expedientes disponibles.";
    return;
  }
  disponibles.value = response.data;
}

async function agregar() {
  if (!elegidos.value.length || guardando.value) return;
  const rechazadas = [...new Set(elegidos.value.map((e) => e.solicitud_rechazada).filter(Boolean))];
  const { isConfirmed } = await Swal.fire({
    icon: "question",
    title: `¿Añadir ${elegidos.value.length} expediente(s) a la solicitud?`,
    html: `El monto de la solicitud pasa de <b>${formato(props.montoActual)}</b> a <b>${formato(nuevoTotal.value)}</b>
      y la solicitud <b>vuelve a pasar por Administración y Gerencia</b>.${
  rechazadas.length
    ? `<br><br>Las solicitudes rechazadas <b>${rechazadas.join(", ")}</b> pasan a eliminadas (sus expedientes vienen a esta).`
    : ""}`,
    showCancelButton: true,
    confirmButtonText: "Sí, añadir",
    cancelButtonText: "Cancelar",
  });
  if (!isConfirmed) return;
  const admin = await askAdminCredentials(
    "Para añadir expedientes a la solicitud, escribe el usuario y la clave de un administrador.",
    PERMISOS_AUTORIZA.solicitudPagoAgregarExpedientes,
  );
  if (!admin) return;
  guardando.value = true;
  const nota = comentario.value.trim() || null;
  const response = await request({
    method: "put",
    url: import.meta.env.VITE_URL_MAIN + "solicitud_pago_agregar_expedientes/" + props.idSolicitud,
    data: {
      expedientes: elegidos.value.map((e) => ({ id_master: e.id_master, id_correlativo: e.id_correlativo, comentario: nota })),
      ...withAuthorization(admin),
    },
  });
  guardando.value = false;
  if (!response.estadoflag) {
    void Swal.fire({ icon: "warning", text: response.mensaje || CONNECTION_ERROR_MESSAGE });
    return;
  }
  notifySuccess(response.mensaje);
  abierto.value = false;
  emit("agregado");
}

watch(abierto, (visible) => {
  if (visible) void cargar();
}, { immediate: true });
</script>

<template>
  <v-dialog
    v-model="abierto"
    :max-width="smAndDown ? undefined : 980"
    :fullscreen="smAndDown"
    :persistent="guardando"
    scrollable
  >
    <v-card class="addexp">
      <div class="addexp__head">
        <v-icon size="22">
          mdi-folder-plus-outline
        </v-icon>
        <span class="addexp__titulo">Añadir expedientes a la solicitud</span>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          color="white"
          aria-label="Cerrar"
          :disabled="guardando"
          @click="abierto = false"
        />
      </div>

      <v-card-text class="addexp__body">
        <div class="addexp__info">
          Expedientes de <b>{{ proveedor }}</b> en <b>{{ moneda }}</b>, de la misma sucursal que la solicitud,
          con conceptos pendientes de pago y sin otra solicitud de pago.
        </div>

        <v-alert
          v-if="error"
          type="warning"
          variant="tonal"
          density="compact"
          class="mb-3"
        >
          {{ error }}
        </v-alert>

        <v-text-field
          v-model="buscar"
          prepend-inner-icon="mdi-magnify"
          label="Buscar expediente o correlativo"
          density="compact"
          variant="outlined"
          hide-details
          clearable
          class="mb-3"
        />

        <v-data-table
          v-model="seleccion"
          :headers="headers"
          :items="filas"
          :search="buscar ?? ''"
          :custom-filter="(_v: unknown, q: string, item?: { raw: ExpedienteDisponible }) =>
            !!item && `${item.raw.expediente} ${item.raw.correlativo ?? ''}`.toLowerCase().includes(q.toLowerCase())"
          item-value="clave"
          show-select
          density="compact"
          :items-per-page="10"
          :loading="cargando"
          loading-text="Cargando los expedientes del proveedor…"
          no-data-text="El proveedor no tiene otros expedientes pendientes de pago que se puedan añadir."
          class="addexp__tabla"
        >
          <template #[`item.expediente`]="{ item }">
            <div class="addexp__exp">
              <b>{{ item.expediente }}</b>
              <small v-if="item.correlativo">Corr. {{ item.correlativo }}</small>
              <small
                v-if="item.solicitud_rechazada"
                class="addexp__rech"
              >Estaba en la solicitud rechazada {{ item.solicitud_rechazada }}</small>
            </div>
          </template>
          <template #[`item.fecha_disponibilidad`]="{ item }">
            {{ item.fecha_disponibilidad ? shortDate(item.fecha_disponibilidad) : "-" }}
          </template>
          <template #[`item.monto`]="{ item }">
            {{ formato(item.monto, item.moneda ?? moneda) }}
          </template>
          <template #[`item.monto_pricing`]="{ item }">
            {{ formato(item.monto_pricing, "USD") }}
          </template>
          <template #[`item.ganancia`]="{ item }">
            <span
              class="addexp__ganancia"
              :class="{ 'addexp__ganancia--neg': num(item.ganancia) < 0 }"
            >{{ formato(item.ganancia, "USD") }}</span>
          </template>
        </v-data-table>

        <v-textarea
          v-if="elegidos.length"
          v-model="comentario"
          label="Comentario para los expedientes añadidos (opcional)"
          variant="outlined"
          density="compact"
          rows="2"
          auto-grow
          counter="1000"
          maxlength="1000"
          class="mt-3"
        />
      </v-card-text>

      <v-card-actions class="addexp__actions">
        <div
          v-if="elegidos.length"
          class="addexp__resumen"
        >
          {{ elegidos.length }} elegido(s): <b>{{ formato(sumaElegidos) }}</b>
          <span class="addexp__sep" />
          Nuevo total de la solicitud: <b class="addexp__badge">{{ formato(nuevoTotal) }}</b>
        </div>
        <v-spacer />
        <v-btn
          variant="tonal"
          :disabled="guardando"
          @click="abierto = false"
        >
          Cancelar
        </v-btn>
        <v-btn
          variant="flat"
          color="primary"
          prepend-icon="mdi-plus"
          :disabled="!elegidos.length"
          :loading="guardando"
          @click="agregar"
        >
          Añadir{{ elegidos.length ? ` (${elegidos.length})` : "" }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.addexp {
  overflow: hidden;
  border-radius: 14px !important;
  color: #0a1f44;
}
.addexp__head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px 10px 18px;
  background: #0a2f6b;
  color: #fff;
}
.addexp__titulo {
  flex: 1;
  font-size: 1.05rem;
  font-weight: 700;
}
.addexp__body {
  padding: 16px !important;
}
.addexp__info {
  margin-bottom: 12px;
  padding: 10px 14px;
  border: 1px solid #d1defc;
  border-radius: 10px;
  background: #eef4ff;
  font-size: 0.875rem;
  overflow-wrap: anywhere;
}
.addexp__tabla {
  border: 1px solid #dbe5f5;
  border-radius: 10px;
}
.addexp__exp {
  display: flex;
  flex-direction: column;
  padding: 4px 0;
}
.addexp__exp small {
  color: #667085;
}
.addexp__exp .addexp__rech {
  color: #b54708;
  font-weight: 600;
}
.addexp__ganancia {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 6px;
  background: #e3f6e8;
  color: #146c2e;
  font-weight: 700;
  white-space: nowrap;
}
.addexp__ganancia--neg {
  background: #fde8e7;
  color: #b42318;
}
.addexp__actions {
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 16px 14px !important;
}
.addexp__resumen {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 0.875rem;
}
.addexp__sep {
  width: 1px;
  height: 16px;
  background: #b8c7e6;
}
.addexp__badge {
  padding: 2px 10px;
  border-radius: 8px;
  background: #cfe0ff;
  color: #0b3d91;
  white-space: nowrap;
}
</style>
