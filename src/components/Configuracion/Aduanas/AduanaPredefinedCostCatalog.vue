<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef, watch } from "vue";
import { storeToRefs } from "pinia";
import { useDisplay } from "vuetify";
import Swal from "sweetalert2";
import moment from "moment";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import { nonNegativeAmount } from "@/components/Configuracion/Pricing/amountRule";
import {
  costFormFrom,
  emptyCostForm,
  endDateRule,
  isCurrentOn,
  nextSale,
  saleFollowsCost,
  selectableOptions,
} from "@/components/Configuracion/Aduanas/aduanaCostRules";
import { suggestedTaxIds, taxOptionTitle } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useDialogSave } from "@/composables/useDialogSave";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaCatalogStore } from "@/stores/aduanaCatalog";
import { usePricingStore } from "@/stores/pricing";
import { useProveedorStore } from "@/stores/proveedor";
import { BILLING_NATURES, CHARGE_BASES } from "@/types/aduanaCatalog";
import type { AduanaCostForm, AduanaPredefinedCost } from "@/types/aduanaCatalog";
import type { Puerto } from "@/types/cotizacion";
import { shortDate } from "@/utils/dates";
import { hasFailed, notifySuccess } from "@/utils/request";

const SCREEN = "aduanaPredefinedCosts";
const CONCEPT_MAX = 150;
const UNIT_MAX = 30;
const IMPORT_CODE = "I";
const headers = [
  { title: "Servicio", key: "service" },
  { title: "Concepto", key: "concept" },
  { title: "Naturaleza", key: "billing_nature" },
  { title: "Sentido", key: "modality" },
  { title: "Embarque", key: "shipment" },
  { title: "Puerto", key: "port" },
  { title: "Régimen", key: "regime" },
  { title: "Base", key: "basis", sortable: false },
  { title: "Costo", key: "cost", align: "end" },
  { title: "Venta", key: "sale", align: "end" },
  { title: "Mínimo", key: "minimum", align: "end" },
  { title: "Impuestos", key: "tax_codes", sortable: false },
  { title: "Vigencia", key: "valid_from" },
  { title: "Activo", key: "active", sortable: false },
  { title: "Acciones", key: "actions", sortable: false, align: "end" },
] as const;

const store = useAduanaCatalogStore();
const pricingStore = usePricingStore();
const proveedorStore = useProveedorStore();
const { costs, services, regimes, multiplierCodes, taxes } = storeToRefs(store);
const { smAndDown, xs } = useDisplay();
const { can } = usePermissions();
const canCreate = can(SCREEN, "NUEVO");
const canEdit = can(SCREEN, "MODIFICAR");

const today = moment().format("YYYY-MM-DD");
const loading = shallowRef(false);
const modalityFilter = ref<number | null>(null);
const serviceFilter = ref<number | null>(null);
const shipmentFilter = ref<number | null>(null);
const onlyCurrent = ref(true);
const dialog = shallowRef(false);
const draft = ref<AduanaCostForm>(emptyCostForm(today));
const saleEdited = shallowRef(false);
const taxesEdited = shallowRef(false);
const portItems = ref<Puerto[]>([]);
const form = useTemplateRef("form");
const { saving, serverError, save } = useDialogSave(dialog, form, persist);
const isEditing = computed(() => Boolean(draft.value.id));

const shownCosts = computed(() =>
  costs.value.filter(
    (cost) =>
      (!modalityFilter.value || cost.modality_id === modalityFilter.value) &&
      (!serviceFilter.value || cost.service_id === serviceFilter.value) &&
      (!shipmentFilter.value || cost.shipment_id === null || cost.shipment_id === shipmentFilter.value) &&
      (!onlyCurrent.value || isCurrentOn(cost, today)),
  ),
);
const emptyText = computed(() =>
  canCreate
    ? "Aún no hay costos predefinidos para estos filtros. Crea uno con el botón Nuevo costo."
    : "Aún no hay costos predefinidos para estos filtros.",
);
const serviceOptions = computed(() => selectableOptions(services.value, draft.value.service_id));
const regimeOptions = computed(() => selectableOptions(regimes.value, draft.value.regime_id));
const taxOptions = computed(() =>
  taxes.value.filter(
    (tax) => tax.scope === "CONCEPT" && (tax.active || draft.value.tax_ids.map(String).includes(String(tax.id))),
  ),
);
const conceptOptions = computed(() => [
  ...new Set(costs.value.filter((cost) => cost.service_id === draft.value.service_id).map((cost) => cost.concept)),
]);
const selectedShipment = computed(() => pricingStore.listShipment.find((shipment) => shipment.id == draft.value.shipment_id));
const isImport = computed(
  () => pricingStore.listModality.find((modality) => modality.id === draft.value.modality_id)?.code === IMPORT_CODE,
);
const portEnabled = computed(() => Boolean(draft.value.modality_id && selectedShipment.value?.id_transport));

const natureTitle = (value: string) => BILLING_NATURES.find((nature) => nature.value === value)?.title ?? value;
const money = (value: number | string | null) => Number(value ?? 0).toFixed(2);
const basisLabel = (cost: AduanaPredefinedCost) => {
  if (cost.basis === "QUANTITY") return `Por ${cost.quantity_unit} (${Number(cost.default_quantity)})`;
  if (cost.basis === "TARIFF_LINE") return `Por línea arancelaria (${cost.included_lines} incluidas)`;
  return cost.multiplier ?? cost.multiplier_code ?? "";
};
const validity = (cost: AduanaPredefinedCost) =>
  `${shortDate(cost.valid_from)} – ${cost.valid_to ? shortDate(cost.valid_to) : "sin fin"}`;

const filled = (value: unknown) => value !== null && value !== undefined && String(value).trim() !== "";
const required = (message: string) => [(value: unknown) => filled(value) || message];
const serviceRules = required("Elige el servicio.");
const conceptRules = required("Escribe el concepto.");
const natureRules = required("Elige la naturaleza del costo.");
const modalityRules = required("Elige el sentido.");
const basisRules = required("Elige la base de cobro.");
const multiplierRules = required("Elige el multiplicador.");
const unitRules = required("Escribe la unidad de la cantidad, por ejemplo hora o día.");
const quantityRules = [(value: unknown) => Number(value) > 0 || "La cantidad por defecto debe ser mayor que cero."];
const linesRules = [
  (value: unknown) =>
    (filled(value) && Number.isInteger(Number(value)) && Number(value) >= 0) ||
    "Indica cuántas líneas arancelarias incluye el precio (0 si se cobra por todas).",
];
const amountRules = [nonNegativeAmount];
const validFromRules = required("Elige la fecha de inicio de la vigencia.");
const validToRules = [() => endDateRule(draft.value.valid_from, draft.value.valid_to)];

watch(
  () => draft.value.billing_nature,
  (nature) => {
    if (!draft.value.id && !taxesEdited.value) draft.value.tax_ids = suggestedTaxIds(taxes.value, nature);
  },
);

watch(
  () => [draft.value.cost, draft.value.billing_nature] as const,
  ([cost, nature]) => {
    draft.value.sale = nextSale(nature, cost, draft.value.sale, saleEdited.value);
  },
);

async function load() {
  loading.value = true;
  const answers = await Promise.all([store.loadCosts(), store.loadServices(), store.loadRegimes(), store.loadTaxes()]);
  loading.value = false;
  const failed = answers.find(hasFailed);
  if (failed) Swal.fire({ icon: "error", text: failed.mensaje });
}

async function searchPorts(search: string | null) {
  const transport = selectedShipment.value?.id_transport;
  if (!transport || !draft.value.modality_id) return;
  const filter = { id_transport: transport, id: draft.value.port_id, search: search || null, limit: 20 };
  if (isImport.value) {
    await pricingStore.getPortEnd(filter);
    portItems.value = pricingStore.listPortEnd;
  } else {
    await pricingStore.getPortBegin(filter);
    portItems.value = pricingStore.listPortBegin;
  }
}

const searchProviders = (search: string | null) =>
  proveedorStore.obtenerProveedorPricing({ id: String(draft.value.provider_id ?? ""), search: search || null });

function clearPort() {
  draft.value.port_id = null;
  portItems.value = [];
}

async function onShipmentChange(shipmentId: number | null) {
  clearPort();
  await store.loadMultiplierCodes(shipmentId);
  if (!multiplierCodes.value.some((multiplier) => multiplier.code === draft.value.multiplier_code)) {
    draft.value.multiplier_code = null;
  }
}

async function persist() {
  const answer = await store.saveCost(draft.value);
  if (!answer.estadoflag) return answer.mensaje;
  notifySuccess(answer.mensaje);
  await load();
  return null;
}

async function openDialog(cost: AduanaPredefinedCost | null) {
  saleEdited.value = cost ? Number(cost.sale) !== Number(cost.cost) : false;
  taxesEdited.value = Boolean(cost);
  const blank = emptyCostForm(today);
  draft.value = cost
    ? costFormFrom(cost)
    : {
        ...blank,
        modality_id: modalityFilter.value,
        service_id: serviceFilter.value,
        shipment_id: shipmentFilter.value,
        tax_ids: suggestedTaxIds(taxes.value, blank.billing_nature),
      };
  portItems.value = cost?.port_id ? [{ id_port: cost.port_id, name: cost.port ?? "" }] : [];
  serverError.value = "";
  dialog.value = true;
  await Promise.all([store.loadMultiplierCodes(draft.value.shipment_id), searchProviders(null)]);
  await nextTick();
  form.value?.resetValidation();
}

async function toggleActive(cost: AduanaPredefinedCost) {
  const answer = await store.saveCost({ ...costFormFrom(cost), active: !cost.active });
  if (answer.estadoflag) notifySuccess(answer.mensaje);
  else Swal.fire({ icon: "warning", text: answer.mensaje });
  await load();
}

onMounted(() =>
  Promise.all([
    load(),
    pricingStore.listModality.length ? null : pricingStore.getModality(),
    pricingStore.listShipment.length ? null : pricingStore.getShipment(),
  ]),
);
</script>

<template>
  <v-card class="px-3 px-sm-5 py-4">
    <div class="d-flex flex-wrap align-center ga-3 mb-4">
      <v-select
        id="aduana-cost-modality-filter"
        v-model="modalityFilter"
        :items="pricingStore.listModality"
        item-title="name"
        item-value="id"
        label="Sentido"
        variant="outlined"
        density="compact"
        clearable
        hide-details
        class="cost-filter"
      />
      <v-autocomplete
        id="aduana-cost-service-filter"
        v-model="serviceFilter"
        :items="services"
        item-title="name"
        item-value="id"
        label="Servicio"
        variant="outlined"
        density="compact"
        clearable
        hide-details
        class="cost-filter"
      />
      <v-autocomplete
        id="aduana-cost-shipment-filter"
        v-model="shipmentFilter"
        :items="pricingStore.listShipment"
        item-title="embarque"
        item-value="id"
        label="Tipo de embarque"
        variant="outlined"
        density="compact"
        clearable
        hide-details
        class="cost-filter"
      />
      <v-switch
        v-model="onlyCurrent"
        label="Solo vigentes"
        color="success"
        density="compact"
        hide-details
      />
      <v-spacer class="d-none d-sm-flex" />
      <v-btn
        v-if="canCreate"
        color="success"
        prepend-icon="mdi-plus"
        :block="xs"
        @click="openDialog(null)"
      >
        Nuevo costo
      </v-btn>
    </div>

    <v-data-table
      :headers="headers"
      :items="shownCosts"
      item-value="id"
      :loading="loading"
      :mobile="smAndDown"
      loading-text="Cargando costos predefinidos…"
      :no-data-text="emptyText"
      class="elevation-1"
    >
      <template #[`item.billing_nature`]="{ item }">
        {{ natureTitle(item.billing_nature) }}
      </template>
      <template #[`item.shipment`]="{ item }">
        {{ item.shipment ?? "Todos" }}
      </template>
      <template #[`item.port`]="{ item }">
        {{ item.port ?? "Todos" }}
      </template>
      <template #[`item.regime`]="{ item }">
        {{ item.regime ?? "Todos" }}
      </template>
      <template #[`item.basis`]="{ item }">
        {{ basisLabel(item) }}
      </template>
      <template #[`item.cost`]="{ item }">
        {{ money(item.cost) }}
      </template>
      <template #[`item.sale`]="{ item }">
        {{ money(item.sale) }}
      </template>
      <template #[`item.minimum`]="{ item }">
        {{ money(item.minimum) }}
      </template>
      <template #[`item.tax_codes`]="{ item }">
        {{ item.tax_codes ?? "—" }}
      </template>
      <template #[`item.valid_from`]="{ item }">
        {{ validity(item) }}
      </template>
      <template #[`item.active`]="{ item }">
        <v-switch
          :model-value="item.active"
          :disabled="!canEdit"
          :aria-label="`${item.active ? 'Desactivar' : 'Activar'} ${item.concept}`"
          color="success"
          density="compact"
          hide-details
          @update:model-value="toggleActive(item)"
        />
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
            @click="openDialog(item)"
          />
        </div>
      </template>
    </v-data-table>

    <v-dialog
      v-model="dialog"
      max-width="900"
      :fullscreen="xs"
      scrollable
    >
      <v-form
        ref="form"
        @submit.prevent="save"
      >
        <v-card>
          <v-card-title class="pt-5 px-6">
            {{ isEditing ? "Editar costo predefinido" : "Nuevo costo predefinido" }}
          </v-card-title>
          <v-card-text class="px-6">
            <v-row density="compact">
              <v-col
                cols="12"
                sm="6"
              >
                <v-autocomplete
                  id="aduana-cost-service"
                  v-model="draft.service_id"
                  :items="serviceOptions"
                  item-title="name"
                  item-value="id"
                  label="Servicio"
                  :rules="serviceRules"
                />
              </v-col>
              <v-col
                cols="12"
                sm="6"
              >
                <v-combobox
                  id="aduana-cost-concept"
                  v-model="draft.concept"
                  :items="conceptOptions"
                  label="Concepto"
                  :rules="conceptRules"
                  :counter="CONCEPT_MAX"
                  :maxlength="CONCEPT_MAX"
                />
              </v-col>
              <v-col
                cols="12"
                sm="6"
              >
                <v-select
                  id="aduana-cost-nature"
                  v-model="draft.billing_nature"
                  :items="BILLING_NATURES"
                  label="Naturaleza"
                  :rules="natureRules"
                />
              </v-col>
              <v-col
                cols="12"
                sm="6"
              >
                <v-select
                  id="aduana-cost-modality"
                  v-model="draft.modality_id"
                  :items="pricingStore.listModality"
                  item-title="name"
                  item-value="id"
                  label="Sentido"
                  :rules="modalityRules"
                  @update:model-value="clearPort"
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-autocomplete
                  id="aduana-cost-shipment"
                  v-model="draft.shipment_id"
                  :items="pricingStore.listShipment"
                  item-title="embarque"
                  item-value="id"
                  label="Tipo de embarque"
                  hint="Vacío: aplica a todos."
                  persistent-hint
                  clearable
                  @update:model-value="onShipmentChange"
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-autocomplete
                  id="aduana-cost-port"
                  v-model="draft.port_id"
                  :items="portItems"
                  item-title="name"
                  item-value="id_port"
                  label="Puerto de despacho"
                  :disabled="!portEnabled"
                  :hint="portEnabled ? 'Vacío: aplica a todos.' : 'Elige primero el sentido y el tipo de embarque.'"
                  persistent-hint
                  clearable
                  no-filter
                  @update:search="searchPorts"
                  @update:focused="(focused: boolean) => focused && searchPorts(null)"
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-select
                  id="aduana-cost-regime"
                  v-model="draft.regime_id"
                  :items="regimeOptions"
                  item-title="name"
                  item-value="id"
                  label="Régimen"
                  hint="Vacío: aplica a todos."
                  persistent-hint
                  clearable
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-select
                  id="aduana-cost-basis"
                  v-model="draft.basis"
                  :items="CHARGE_BASES"
                  label="Base de cobro"
                  :rules="basisRules"
                />
              </v-col>
              <v-col
                v-if="draft.basis === 'MULTIPLIER'"
                cols="12"
                sm="8"
              >
                <v-select
                  id="aduana-cost-multiplier"
                  v-model="draft.multiplier_code"
                  :items="multiplierCodes"
                  item-title="name"
                  item-value="code"
                  label="Multiplicador"
                  :rules="multiplierRules"
                />
              </v-col>
              <template v-else-if="draft.basis === 'QUANTITY'">
                <v-col
                  cols="12"
                  sm="4"
                >
                  <v-text-field
                    id="aduana-cost-unit"
                    v-model="draft.quantity_unit"
                    label="Unidad"
                    placeholder="hora, día, permiso…"
                    :rules="unitRules"
                    :counter="UNIT_MAX"
                    :maxlength="UNIT_MAX"
                  />
                </v-col>
                <v-col
                  cols="12"
                  sm="4"
                >
                  <v-text-field
                    id="aduana-cost-quantity"
                    v-model="draft.default_quantity"
                    label="Cantidad por defecto"
                    type="number"
                    min="0"
                    :rules="quantityRules"
                  />
                </v-col>
              </template>
              <v-col
                v-else
                cols="12"
                sm="8"
              >
                <v-text-field
                  id="aduana-cost-lines"
                  v-model="draft.included_lines"
                  label="Líneas arancelarias incluidas"
                  type="number"
                  min="0"
                  hint="Se cobra por cada línea adicional. 0 cobra todas."
                  persistent-hint
                  :rules="linesRules"
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-text-field
                  id="aduana-cost-cost"
                  v-model="draft.cost"
                  label="Costo"
                  type="number"
                  min="0"
                  prefix="$"
                  :rules="amountRules"
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-text-field
                  id="aduana-cost-sale"
                  v-model="draft.sale"
                  label="Venta"
                  type="number"
                  min="0"
                  prefix="$"
                  :rules="amountRules"
                  :hint="
                    saleFollowsCost(draft.billing_nature)
                      ? 'Se llena con el costo; vender por encima del costo puede volver gravable este reembolso.'
                      : ''
                  "
                  persistent-hint
                  @update:model-value="saleEdited = true"
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-text-field
                  id="aduana-cost-minimum"
                  v-model="draft.minimum"
                  label="Mínimo"
                  type="number"
                  min="0"
                  prefix="$"
                  :rules="amountRules"
                />
              </v-col>
              <v-col cols="12">
                <v-autocomplete
                  id="aduana-cost-taxes"
                  v-model="draft.tax_ids"
                  :items="taxOptions"
                  :item-title="taxOptionTitle"
                  item-value="id"
                  label="Impuestos"
                  hint="Impuestos sobre el concepto. Al crear un costo se sugieren según la naturaleza."
                  persistent-hint
                  multiple
                  chips
                  closable-chips
                  @update:model-value="taxesEdited = true"
                />
              </v-col>
              <v-col
                cols="12"
                sm="6"
              >
                <v-autocomplete
                  id="aduana-cost-provider"
                  v-model="draft.provider_id"
                  :items="proveedorStore.lstProveedores"
                  item-title="namelong"
                  item-value="id"
                  label="Proveedor"
                  clearable
                  no-filter
                  @update:search="searchProviders"
                />
              </v-col>
              <v-col
                cols="12"
                sm="3"
              >
                <FormatFecha
                  id="aduana-cost-valid-from"
                  v-model="draft.valid_from"
                  label="Vigente desde"
                  :rules="validFromRules"
                />
              </v-col>
              <v-col
                cols="12"
                sm="3"
              >
                <FormatFecha
                  id="aduana-cost-valid-to"
                  v-model="draft.valid_to"
                  label="Vigente hasta"
                  :rules="validToRules"
                  :min="draft.valid_from ?? undefined"
                  clearable
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-checkbox
                  v-model="draft.use_minimum"
                  label="Usar mínimo"
                  hide-details
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-checkbox
                  v-model="draft.preloaded"
                  label="Precargar en la cotización"
                  hint="Si lo desmarcas, la cotización lo ofrece como opcional."
                  persistent-hint
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-switch
                  v-model="draft.active"
                  label="Activo"
                  color="success"
                  hide-details
                />
              </v-col>
            </v-row>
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
              {{ isEditing ? "Guardar cambios" : "Crear costo" }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-form>
    </v-dialog>
  </v-card>
</template>

<style scoped>
.cost-filter {
  flex: 1 1 200px;
  max-width: 280px;
}

@media (max-width: 599px) {
  .cost-filter {
    max-width: none;
  }
}
</style>
