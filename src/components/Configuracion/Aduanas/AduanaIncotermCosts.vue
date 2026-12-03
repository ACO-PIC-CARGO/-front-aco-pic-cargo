<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef } from "vue";
import { storeToRefs } from "pinia";
import { useDisplay } from "vuetify";
import Swal from "sweetalert2";
import { nonNegativeAmount } from "@/components/Configuracion/Pricing/amountRule";
import {
  COST_SECTIONS,
  copyCostForm,
  costFormFrom,
  emptyCostForm,
  selectableOptions,
  withCurrentMultiplier,
} from "@/components/Configuracion/Aduanas/aduanaCostRules";
import { useDialogSave } from "@/composables/useDialogSave";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaCatalogStore } from "@/stores/aduanaCatalog";
import { useProveedorStore } from "@/stores/proveedor";
import type { AduanaCostForm, AduanaCostRoute, AduanaCostSection, AduanaPredefinedCost } from "@/types/aduanaCatalog";
import { hasFailed, notifySuccess } from "@/utils/request";

const props = defineProps<{ route: AduanaCostRoute; title: string }>();
const emit = defineEmits<{ changed: [] }>();

const SCREEN = "aduanaPredefinedCosts";
const CONCEPT_MAX = 150;
const MONEY = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const headers = [
  { title: "Concepto", key: "concept" },
  { title: "Proveedor", key: "provider" },
  { title: "Multiplicador", key: "multiplier" },
  { title: "Precio", key: "price", align: "end" },
  { title: "Estado", key: "active", sortable: false },
  { title: "", key: "actions", sortable: false, align: "end" },
] as const;

const store = useAduanaCatalogStore();
const proveedorStore = useProveedorStore();
const { costs, services, costMultipliers } = storeToRefs(store);
const { smAndDown, xs } = useDisplay();
const { can } = usePermissions();
const canCreate = can(SCREEN, "NUEVO");
const canEdit = can(SCREEN, "MODIFICAR");
const canDelete = can(SCREEN, "ELIMINAR");

const section = ref<AduanaCostSection>("ADUANA");
const loading = shallowRef(false);
const dialog = shallowRef(false);
const dialogTitle = shallowRef("");
const draft = ref<AduanaCostForm>(emptyCostForm("ADUANA"));
const source = shallowRef<AduanaPredefinedCost | null>(null);
const form = useTemplateRef("form");
const { saving, serverError, save } = useDialogSave(dialog, form, persist);

const sectionTitle = (value: AduanaCostSection) => COST_SECTIONS.find((item) => item.value === value)!.title;
const countOf = (value: AduanaCostSection) => costs.value.filter((cost) => cost.section === value).length;
const shownCosts = computed(() => costs.value.filter((cost) => cost.section === section.value));
const emptyText = computed(() =>
  canCreate
    ? `Este incoterm aún no tiene costos en ${sectionTitle(section.value)}. Pulsa Agregar costo para crear el primero.`
    : `Este incoterm aún no tiene costos en ${sectionTitle(section.value)}.`,
);
const serviceItems = computed(() => selectableOptions(services.value, draft.value.service_id));
const multiplierItems = computed(() => withCurrentMultiplier(costMultipliers.value, source.value));
const providerItems = computed(() => {
  const current = source.value;
  const listed = proveedorStore.lstProveedores;
  return current && !listed.some((item) => item.id === current.provider_id)
    ? [{ id: current.provider_id, namelong: current.provider ?? "" }, ...listed]
    : listed;
});

const required = (message: string) => (value: unknown) => (value !== null && value !== undefined && String(value).trim() !== "") || message;
const conceptRules = [required("Escribe el concepto.")];
const serviceRules = [required("Elige el servicio.")];
const providerRules = [required("Elige el proveedor.")];
const multiplierRules = [required("Elige el multiplicador.")];
const priceRules = [required("Escribe el precio."), nonNegativeAmount];
const minimumRules = [required("Escribe el valor mínimo."), nonNegativeAmount];

async function load() {
  loading.value = true;
  const answer = await store.loadCosts(props.route);
  loading.value = false;
  if (hasFailed(answer)) Swal.fire({ icon: "error", text: answer.mensaje });
}

const searchProviders = (search: string | null) =>
  proveedorStore.obtenerProveedorPricing({ id: String(draft.value.provider_id ?? ""), search: search || null });

async function openDialog(title: string, next: AduanaCostForm, cost: AduanaPredefinedCost | null) {
  dialogTitle.value = title;
  draft.value = next;
  source.value = cost;
  serverError.value = "";
  dialog.value = true;
  searchProviders(null);
  await nextTick();
  form.value?.resetValidation();
}

const openNew = () => openDialog("Nuevo costo", emptyCostForm(section.value), null);
const openEdit = (cost: AduanaPredefinedCost) => openDialog("Editar costo", costFormFrom(cost), cost);
const openCopy = (cost: AduanaPredefinedCost) => openDialog(`Copiar «${cost.concept}»`, copyCostForm(cost), cost);

async function persist() {
  const answer = await store.saveCost(props.route, draft.value);
  if (!answer.estadoflag) return answer.mensaje;
  notifySuccess(draft.value.id ? "Guardamos los cambios del costo." : "Creamos el costo.");
  await load();
  emit("changed");
  return null;
}

async function remove(cost: AduanaPredefinedCost) {
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    titleText: `¿Eliminar el costo «${cost.concept}»?`,
    text: "Las cotizaciones nuevas ya no lo cargarán. Si solo quieres dejar de usarlo por un tiempo, desactívalo.",
    showCancelButton: true,
    confirmButtonText: "Eliminar",
    cancelButtonText: "Cancelar",
  });
  if (!isConfirmed) return;
  const answer = await store.removeCost(cost.id);
  if (answer.estadoflag) notifySuccess(answer.mensaje);
  else Swal.fire({ icon: "warning", text: answer.mensaje });
  await load();
  emit("changed");
}

onMounted(load);
</script>

<template>
  <v-card variant="outlined">
    <div class="d-flex flex-wrap align-center ga-3 px-4 pt-4">
      <h2 class="text-title-medium font-weight-bold">
        {{ title }}
      </h2>
      <v-spacer />
      <v-btn
        v-if="canCreate"
        color="success"
        prepend-icon="mdi-plus"
        :block="xs"
        @click="openNew"
      >
        Agregar costo
      </v-btn>
    </div>

    <v-tabs
      v-model="section"
      color="primary"
      class="px-2"
    >
      <v-tab
        v-for="item in COST_SECTIONS"
        :key="item.value"
        :value="item.value"
      >
        {{ item.title }}
        <v-chip
          size="x-small"
          class="ml-2"
          variant="tonal"
        >
          {{ countOf(item.value) }}
        </v-chip>
      </v-tab>
    </v-tabs>
    <v-divider />

    <v-data-table
      :headers="headers"
      :items="shownCosts"
      item-value="id"
      :loading="loading"
      :mobile="smAndDown"
      density="comfortable"
      :items-per-page="-1"
      hide-default-footer
      loading-text="Cargando costos…"
      :no-data-text="emptyText"
    >
      <template #[`item.concept`]="{ item }">
        <div class="py-2">
          <div class="font-weight-medium">
            {{ item.concept }}
          </div>
          <div class="text-body-small text-medium-emphasis">
            {{ item.service }}
          </div>
        </div>
      </template>
      <template #[`item.price`]="{ item }">
        <div class="text-no-wrap">
          {{ MONEY.format(Number(item.price)) }}
        </div>
        <div
          v-if="item.use_minimum"
          class="text-body-small text-medium-emphasis text-no-wrap"
        >
          Mínimo {{ MONEY.format(Number(item.minimum)) }}
        </div>
      </template>
      <template #[`item.active`]="{ item }">
        <v-chip
          :color="item.active ? 'success' : 'grey'"
          size="small"
          variant="tonal"
        >
          {{ item.active ? "Activo" : "Inactivo" }}
        </v-chip>
      </template>
      <template #[`item.actions`]="{ item }">
        <div class="d-flex justify-end">
          <v-btn
            v-if="canEdit"
            icon="mdi-pencil"
            variant="text"
            size="small"
            color="warning"
            :aria-label="`Editar ${item.concept}`"
            @click="openEdit(item)"
          />
          <v-btn
            v-if="canCreate"
            icon="mdi-content-copy"
            variant="text"
            size="small"
            color="primary"
            :aria-label="`Copiar ${item.concept}`"
            @click="openCopy(item)"
          />
          <v-btn
            v-if="canDelete"
            icon="mdi-delete"
            variant="text"
            size="small"
            color="error"
            :aria-label="`Eliminar ${item.concept}`"
            @click="remove(item)"
          />
        </div>
      </template>
    </v-data-table>

    <v-dialog
      v-model="dialog"
      max-width="560"
      :fullscreen="xs"
    >
      <v-form
        ref="form"
        @submit.prevent="save"
      >
        <v-card>
          <v-card-title class="pt-5 px-6">
            {{ dialogTitle }}
          </v-card-title>
          <v-card-subtitle class="px-6">
            {{ title }} · {{ sectionTitle(draft.section) }}
          </v-card-subtitle>
          <v-card-text class="px-6">
            <v-text-field
              id="aduana-cost-concept"
              v-model="draft.concept"
              label="Concepto"
              :rules="conceptRules"
              :counter="CONCEPT_MAX"
              :maxlength="CONCEPT_MAX"
            />
            <v-select
              id="aduana-cost-service"
              v-model="draft.service_id"
              :items="serviceItems"
              item-title="name"
              item-value="id"
              label="Servicio"
              :rules="serviceRules"
            />
            <v-autocomplete
              id="aduana-cost-provider"
              v-model="draft.provider_id"
              :items="providerItems"
              item-title="namelong"
              item-value="id"
              label="Proveedor"
              no-filter
              :rules="providerRules"
              @update:search="searchProviders"
            />
            <v-select
              id="aduana-cost-multiplier"
              v-model="draft.multiplier_id"
              :items="multiplierItems"
              item-title="name"
              item-value="id"
              label="Multiplicador"
              hint="Define cuántas veces se cobra el precio en la cotización."
              persistent-hint
              :rules="multiplierRules"
            />
            <v-text-field
              id="aduana-cost-price"
              v-model="draft.price"
              class="mt-2"
              label="Precio"
              type="number"
              min="0"
              step="0.01"
              prefix="US$"
              :rules="priceRules"
            />
            <v-switch
              v-model="draft.use_minimum"
              label="Cobrar un valor mínimo"
              color="success"
              hide-details
            />
            <v-text-field
              v-if="draft.use_minimum"
              id="aduana-cost-minimum"
              v-model="draft.minimum"
              label="Valor mínimo"
              type="number"
              min="0"
              step="0.01"
              prefix="US$"
              hint="Si el cálculo da menos, la cotización cobra este valor."
              persistent-hint
              :rules="minimumRules"
            />
            <v-switch
              v-model="draft.active"
              label="Activo"
              color="success"
              hide-details
            />
            <v-alert
              v-if="serverError"
              type="warning"
              variant="tonal"
              class="mt-4"
              :text="serverError"
            />
          </v-card-text>
          <v-card-actions class="px-6 pb-5">
            <v-spacer />
            <v-btn
              variant="text"
              @click="dialog = false"
            >
              Cancelar
            </v-btn>
            <v-btn
              type="submit"
              color="success"
              variant="flat"
              :loading="saving"
            >
              {{ draft.id ? "Guardar cambios" : "Crear costo" }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-form>
    </v-dialog>
  </v-card>
</template>
