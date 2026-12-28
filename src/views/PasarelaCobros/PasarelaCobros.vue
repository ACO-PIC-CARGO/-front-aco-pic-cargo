<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { storeToRefs } from "pinia";
import Swal from "sweetalert2";
import { useAppStore } from "@/stores/app";
import { useBranchTimeZoneStore } from "@/stores/branchTimeZone";
import { usePermissions } from "@/composables/usePermissions";
import { estadoCobro, sePuedeCobrar, usePasarelaCobrosStore } from "@/stores/pasarelaCobros";
import type { Cobro, EstadoCobro } from "@/stores/pasarelaCobros";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import NuevoCobroDialog from "@/components/PasarelaCobros/NuevoCobroDialog.vue";
import PagoTarjetaDialog from "@/components/PasarelaCobros/PagoTarjetaDialog.vue";
import { currentMonthToDate, shortDate } from "@/utils/dates";
import { inTimeZone } from "@/utils/timeZone";
import { notifySuccess } from "@/utils/request";

const SCREEN = "pasarelaCobros";
const HEADERS = [
  { title: "Código", key: "codigo" },
  { title: "Fecha", key: "created_at" },
  { title: "Descripción", key: "descripcion" },
  { title: "Cliente", key: "cliente_nombre" },
  { title: "Referencia", key: "referencia" },
  { title: "Monto", key: "monto", align: "end" },
  { title: "Estado", key: "estado", sortable: false },
  { title: "Acciones", key: "acciones", sortable: false, align: "center" },
] as const;

const ESTADOS: Record<EstadoCobro, { texto: string; color: string }> = {
  pendiente: { texto: "Pendiente de pago", color: "grey" },
  en_proceso: { texto: "Pago en curso", color: "blue" },
  revision: { texto: "En revisión del banco", color: "orange" },
  pagado: { texto: "Pagado", color: "success" },
  rechazado: { texto: "Rechazado", color: "error" },
  anulado: { texto: "Anulado", color: "grey-darken-1" },
};

const appStore = useAppStore();
appStore.mainTitle = "COBROS CON TARJETA";
const store = usePasarelaCobrosStore();
const branchTimeZoneStore = useBranchTimeZoneStore();
const { cobros, config } = storeToRefs(store);
const { can } = usePermissions();
const canCreate = can(SCREEN, "NUEVO");
const canCancel = can(SCREEN, "ELIMINAR");

const { fechainicio, fechafin } = currentMonthToDate();
const desde = ref<string | null>(fechainicio);
const hasta = ref<string | null>(fechafin);
const search = ref("");
const loading = ref(false);
const errorMessage = ref("");
const nuevoOpen = ref(false);
const pagoOpen = ref(false);
const pagoCodigo = ref<string | null>(null);

const filas = computed(() => cobros.value.map((cobro) => ({ ...cobro, estado: estadoCobro(cobro) })));

const fecha = (value: string | null) => (value ? shortDate(inTimeZone(value, branchTimeZoneStore.timeZone)) : "");
const hora = (value: string | null) => (value ? inTimeZone(value, branchTimeZoneStore.timeZone).format("HH:mm") : "");
const monto = (cobro: Cobro) =>
  `${cobro.moneda} ${Number(cobro.monto).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

async function load() {
  loading.value = true;
  errorMessage.value = (await store.loadCobros({ desde: desde.value, hasta: hasta.value })) ?? "";
  loading.value = false;
}

function cobrar(cobro: Cobro) {
  pagoCodigo.value = cobro.codigo;
  pagoOpen.value = true;
}

async function onCreated(codigo: string) {
  await load();
  if (!config.value.habilitado) return;
  const { isConfirmed } = await Swal.fire({
    icon: "question",
    title: `¿Cobrar ${codigo} ahora?`,
    text: "Puedes cobrarlo ahora con la tarjeta del cliente o más tarde desde el listado.",
    showCancelButton: true,
    confirmButtonText: "Cobrar ahora",
    cancelButtonText: "Más tarde",
    reverseButtons: true,
  });
  if (isConfirmed) {
    pagoCodigo.value = codigo;
    pagoOpen.value = true;
  }
}

async function anular(cobro: Cobro) {
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    title: `¿Anular el cobro ${cobro.codigo}?`,
    text: `${cobro.descripcion} · ${monto(cobro)}. Ya no se podrá cobrar.`,
    showCancelButton: true,
    confirmButtonText: "Sí, anular",
    cancelButtonText: "Volver",
    confirmButtonColor: "#c62828",
    reverseButtons: true,
  });
  if (!isConfirmed) return;
  const response = await store.cancelCobro(cobro.codigo);
  if (!response.estadoflag) {
    await Swal.fire({ icon: "warning", title: "No se anuló", text: response.mensaje });
    return;
  }
  notifySuccess(response.mensaje);
  load();
}

onMounted(async () => {
  branchTimeZoneStore.load();
  await Promise.all([store.loadConfig(), load()]);
});
</script>

<template>
  <v-container fluid>
    <v-alert
      v-if="!config.habilitado && config.mensaje"
      type="info"
      variant="tonal"
      class="mb-4"
      :text="config.mensaje"
    />

    <v-card>
      <v-card-text>
        <v-row dense align="center">
          <v-col cols="12" sm="6" md="2">
            <FormatFecha v-model="desde" label="Desde" :outlined="true" density="comfortable" hide-details clearable />
          </v-col>
          <v-col cols="12" sm="6" md="2">
            <FormatFecha v-model="hasta" label="Hasta" :outlined="true" density="comfortable" hide-details clearable />
          </v-col>
          <v-col cols="12" md="4">
            <v-text-field
              v-model="search"
              label="Buscar por código, cliente, descripción o referencia"
              prepend-inner-icon="mdi-magnify"
              variant="outlined"
              density="comfortable"
              hide-details
              clearable
            />
          </v-col>
          <v-col cols="12" md="4" class="d-flex ga-2 justify-md-end flex-wrap">
            <v-btn variant="tonal" prepend-icon="mdi-filter-outline" :loading="loading" @click="load">Filtrar</v-btn>
            <v-btn
              v-if="canCreate"
              color="primary"
              variant="flat"
              prepend-icon="mdi-plus"
              @click="nuevoOpen = true"
            >
              Nuevo cobro
            </v-btn>
          </v-col>
        </v-row>
      </v-card-text>

      <v-alert v-if="errorMessage" type="warning" variant="tonal" class="mx-4 mb-4" :text="errorMessage" />

      <v-data-table
        :headers="HEADERS"
        :items="filas"
        :search="search"
        :loading="loading"
        loading-text="Cargando cobros…"
        no-data-text="No hay cobros en estas fechas."
        items-per-page-text="Filas por página"
        item-value="codigo"
        density="comfortable"
      >
        <template #[`item.created_at`]="{ item }">
          {{ fecha(item.created_at) }} <span class="text-medium-emphasis">{{ hora(item.created_at) }}</span>
        </template>
        <template #[`item.cliente_nombre`]="{ item }">
          <div>{{ item.cliente_nombre || "—" }}</div>
          <div v-if="item.cliente_correo" class="text-caption text-medium-emphasis">{{ item.cliente_correo }}</div>
        </template>
        <template #[`item.referencia`]="{ item }">{{ item.referencia || "—" }}</template>
        <template #[`item.monto`]="{ item }">
          <span class="font-weight-medium">{{ monto(item) }}</span>
        </template>
        <template #[`item.estado`]="{ item }">
          <v-chip :color="ESTADOS[item.estado].color" size="small" variant="tonal">{{ ESTADOS[item.estado].texto }}</v-chip>
          <div v-if="item.estado === 'pagado'" class="text-caption text-medium-emphasis">{{ fecha(item.pagado_at) }} {{ hora(item.pagado_at) }}</div>
          <div v-else-if="item.estado === 'rechazado' && item.respuesta_mensaje" class="text-caption text-medium-emphasis">
            {{ item.respuesta_mensaje }}
          </div>
        </template>
        <template #[`item.acciones`]="{ item }">
          <div class="d-flex ga-1 justify-center">
            <v-btn
              v-if="canCreate && config.habilitado && sePuedeCobrar(item)"
              size="small"
              color="primary"
              variant="tonal"
              prepend-icon="mdi-credit-card-outline"
              @click="cobrar(item)"
            >
              Cobrar
            </v-btn>
            <v-tooltip v-if="canCancel && item.status && !item.pagadoflag && item.estado !== 'revision'" text="Anular cobro" location="top">
              <template #activator="{ props }">
                <v-btn v-bind="props" icon="mdi-cancel" size="small" variant="text" color="error" aria-label="Anular cobro" @click="anular(item)" />
              </template>
            </v-tooltip>
          </div>
        </template>
      </v-data-table>
    </v-card>

    <NuevoCobroDialog v-model="nuevoOpen" :monedas="config.monedas.length ? config.monedas : ['USD']" @created="onCreated" />
    <PagoTarjetaDialog v-model="pagoOpen" :codigo="pagoCodigo" @finished="load" />
  </v-container>
</template>
