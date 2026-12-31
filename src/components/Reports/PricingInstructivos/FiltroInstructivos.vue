<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import http from "@/api/http";
import type { ApiResponse } from "@/types/api";
import { useAppStore } from "@/stores/app";
import { usePricingStore } from "@/stores/pricing";
import { useMasterusuariosStore } from "@/stores/masterusuarios";
import { useShipmentSubtypeStore } from "@/stores/shipmentSubtype";
import { chosenOptionTitle } from "@/utils/selectOptions";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import { emptyFilter, filterProblem, maxHasta } from "./pricingInstructivos";
import type { InstructivosFilter } from "./pricingInstructivos";

const props = defineProps<{ modelValue: InstructivosFilter; defaults: { desde: string; hasta: string } }>();
const emit = defineEmits<{ apply: [filter: InstructivosFilter]; close: [] }>();

const appStore = useAppStore();
const pricingStore = usePricingStore();
const masterusuariosStore = useMasterusuariosStore();

// Se edita una copia: la pantalla solo cambia al dar "Filtrar".
const draft = ref<InstructivosFilter>({ ...props.modelValue });
watch(
  () => props.modelValue,
  (value) => (draft.value = { ...value }),
);
const problem = ref("");

// Sub tipo de embarque depende del tipo de embarque, igual que en la cotización.
const shipmentSubtypeStore = useShipmentSubtypeStore();
const shipmentSubtypes = computed(() => shipmentSubtypeStore.ofShipment(draft.value.id_shipment));
function cambiarTipoEmbarque() {
  if (!shipmentSubtypes.value.some((subtype) => subtype.id === draft.value.id_shipment_subtype)) {
    draft.value.id_shipment_subtype = null;
  }
}

const GESTION_OPTIONS = [
  { title: "Sin gestión confirmada", value: "SIN" },
  { title: "Con gestión confirmada", value: "CON" },
];
const STATUS_OPTIONS = [
  { title: "Abierto", value: "0" },
  { title: "Cerrado", value: "1" },
];

interface Gestor { id_user: number; nombre: string; cantidad: number }
const gestores = ref<{ value: number; title: string }[]>([]);
const loadingCatalogs = ref(false);

async function loadGestores() {
  try {
    const { data } = await http<ApiResponse<Gestor[]>>({ method: "get", url: `${import.meta.env.VITE_URL_MAIN}master_gestores` });
    gestores.value = data.estadoflag ? data.data.map((g) => ({ value: g.id_user, title: g.nombre })) : [];
  } catch {
    gestores.value = [];
  }
}

function apply() {
  problem.value = filterProblem(draft.value);
  if (problem.value) return;
  emit("apply", { ...draft.value });
}

function clear() {
  problem.value = "";
  draft.value = emptyFilter(props.defaults.desde, props.defaults.hasta);
  emit("apply", { ...draft.value });
}

onMounted(async () => {
  loadingCatalogs.value = true;
  await Promise.all([
    appStore.clientes.length ? null : appStore.cargarClientes(),
    pricingStore.listEjecutivo.length ? null : pricingStore.getCargarEjecutivo(),
    pricingStore.listMarketing.length ? null : pricingStore.getMarketingList(),
    pricingStore.listQuoteStatus.length ? null : pricingStore.getQuoteStatus(),
    pricingStore.listModality.length ? null : pricingStore.getModality(),
    pricingStore.listShipment.length ? null : pricingStore.getShipment(),
    shipmentSubtypeStore.subtypes.length ? null : shipmentSubtypeStore.load(),
    pricingStore.listIncoterms.length ? null : pricingStore.getIncoterms(),
    masterusuariosStore.lstTemperatura?.length ? null : masterusuariosStore.cargarTemperaturaLeds(),
    loadGestores(),
  ]);
  loadingCatalogs.value = false;
});
</script>

<template>
  <v-card
    elevation="1"
    class="filtro-instructivos"
  >
    <v-card-title class="d-flex align-center">
      Filtrar instructivos
      <v-spacer />
      <v-btn
        variant="text"
        icon="mdi-close"
        aria-label="Cerrar filtros"
        @click="emit('close')"
      />
    </v-card-title>
    <v-progress-linear
      v-if="loadingCatalogs"
      indeterminate
      color="primary"
    />
    <div
      v-if="loadingCatalogs"
      class="text-body-small text-medium-emphasis px-4 pt-1"
    >
      Cargando listas de clientes, ejecutivos y catálogos...
    </div>
    <v-card-text>
      <v-row density="compact">
        <v-col cols="12">
          <b>Fecha de instructivo</b> <span class="text-body-small text-medium-emphasis">(máximo un año)</span>
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <FormatFecha
            v-model="draft.desde"
            :dense="true"
            label="Instructivo desde*"
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <FormatFecha
            v-model="draft.hasta"
            :dense="true"
            label="Instructivo hasta*"
            :max="draft.desde ? maxHasta(draft.desde) : undefined"
          />
        </v-col>
      </v-row>

      <v-divider class="my-3" />
      <div class="filtro-instructivos__section">
        <v-icon size="20">
          mdi-clipboard-text-outline
        </v-icon>
        Cotización (Pricing)
      </div>
      <v-row density="compact">
        <v-col
          cols="12"
          md="6"
        >
          <v-autocomplete
            v-model="draft.id_cliente"
            :items="appStore.clientes"
            item-title="namelong"
            item-value="id"
            label="Cliente"
            density="compact"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-autocomplete
            v-model="draft.id_vendedor"
            :items="pricingStore.listEjecutivo"
            item-title="nombrecompleto"
            item-value="id"
            label="Ejecutivo de ventas"
            density="compact"
            clearable
          >
            <template #selection="{ internalItem }">
              {{ chosenOptionTitle(internalItem) }}
            </template>
          </v-autocomplete>
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-autocomplete
            v-model="draft.id_pricing"
            :items="pricingStore.listEjecutivo"
            item-title="nombrecompleto"
            item-value="id"
            label="Pricing"
            density="compact"
            clearable
          >
            <template #selection="{ internalItem }">
              {{ chosenOptionTitle(internalItem) }}
            </template>
          </v-autocomplete>
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-autocomplete
            v-model="draft.id_marketing"
            :items="pricingStore.listMarketing"
            item-title="name"
            item-value="id"
            label="Tipo de marketing"
            density="compact"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-autocomplete
            v-model="draft.id_status"
            :items="pricingStore.listQuoteStatus"
            item-title="name"
            item-value="id"
            label="Estado de la cotización"
            density="compact"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-autocomplete
            v-model="draft.id_temperatura"
            :items="masterusuariosStore.lstTemperatura ?? []"
            item-title="descripcion"
            item-value="id"
            label="Temperatura de lead"
            density="compact"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-autocomplete
            v-model="draft.id_modality"
            :items="pricingStore.listModality"
            item-title="name"
            item-value="id"
            label="Sentido"
            density="compact"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-autocomplete
            v-model="draft.id_incoterm"
            :items="pricingStore.listIncoterms"
            item-title="name"
            item-value="id"
            label="Incoterm"
            density="compact"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-autocomplete
            v-model="draft.id_shipment"
            :items="pricingStore.listShipment"
            item-title="embarque"
            item-value="id"
            label="Tipo de embarque"
            density="compact"
            clearable
            @update:model-value="cambiarTipoEmbarque"
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-autocomplete
            v-model="draft.id_shipment_subtype"
            :items="shipmentSubtypes"
            item-title="name"
            item-value="id"
            label="Sub tipo de embarque"
            :placeholder="draft.id_shipment ? '' : 'Elige primero el tipo de embarque'"
            persistent-placeholder
            :disabled="!draft.id_shipment"
            no-data-text="Este tipo de embarque no tiene sub tipos"
            density="compact"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <FormatFecha
            v-model="draft.creacion_desde"
            :dense="true"
            label="Fecha creación desde"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <FormatFecha
            v-model="draft.creacion_hasta"
            :dense="true"
            label="Fecha creación hasta"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <FormatFecha
            v-model="draft.envio_desde"
            :dense="true"
            label="Fecha envío cliente desde"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <FormatFecha
            v-model="draft.envio_hasta"
            :dense="true"
            label="Fecha envío cliente hasta"
            clearable
          />
        </v-col>
      </v-row>

      <v-divider class="my-3" />
      <div class="filtro-instructivos__section">
        <v-icon size="20">
          mdi-file-search-outline
        </v-icon>
        Expediente máster
      </div>
      <p class="text-body-small text-medium-emphasis mb-2">
        Al usar un filtro de máster solo se muestran las cargas que ya tienen un máster asignado.
      </p>
      <v-row density="compact">
        <v-col
          cols="12"
          md="6"
        >
          <FormatFecha
            v-model="draft.etd_desde"
            :dense="true"
            label="Fecha ETD desde"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <FormatFecha
            v-model="draft.etd_hasta"
            :dense="true"
            label="Fecha ETD hasta"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <FormatFecha
            v-model="draft.eta_desde"
            :dense="true"
            label="Fecha ETA desde"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <FormatFecha
            v-model="draft.eta_hasta"
            :dense="true"
            label="Fecha ETA hasta"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-select
            v-model="draft.gestion"
            :items="GESTION_OPTIONS"
            label="Gestión"
            density="compact"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-autocomplete
            v-model="draft.id_gestion_user"
            :items="gestores"
            label="Gestionado por"
            no-data-text="Nadie ha confirmado la gestión de un expediente con ese nombre"
            density="compact"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-select
            v-model="draft.status_op"
            :items="STATUS_OPTIONS"
            label="Estado operativo"
            placeholder="Todos"
            persistent-placeholder
            density="compact"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-select
            v-model="draft.status_adm"
            :items="STATUS_OPTIONS"
            label="Estado administrativo"
            placeholder="Todos"
            persistent-placeholder
            density="compact"
            clearable
          />
        </v-col>
      </v-row>

      <v-alert
        v-if="problem"
        type="error"
        variant="tonal"
        density="compact"
        class="mt-2"
      >
        {{ problem }}
      </v-alert>
    </v-card-text>
    <v-card-actions>
      <v-spacer />
      <v-btn
        color="success"
        variant="flat"
        prepend-icon="mdi-filter-check-outline"
        @click="apply()"
      >
        Filtrar
      </v-btn>
      <v-btn
        prepend-icon="mdi-refresh"
        @click="clear()"
      >
        Limpiar
      </v-btn>
    </v-card-actions>
  </v-card>
</template>

<style scoped>
.filtro-instructivos__section {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 700;
  margin-bottom: 8px;
}
</style>
