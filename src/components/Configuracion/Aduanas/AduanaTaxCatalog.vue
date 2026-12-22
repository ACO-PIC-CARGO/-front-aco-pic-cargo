<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef } from "vue";
import { storeToRefs } from "pinia";
import { useDisplay } from "vuetify";
import { baseLabel, computeTaxes, sumTaxes } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";
import type { TaxOverride } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";
import {
  amountRule,
  baseTaxOptions,
  emptyTaxForm,
  goodsTaxesFor,
  taxFormFrom,
  taxOptionTitle,
} from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useDialogSave } from "@/composables/useDialogSave";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaCatalogStore } from "@/stores/aduanaCatalog";
import { usePricingStore } from "@/stores/pricing";
import { TAX_COMPONENTS } from "@/types/aduanaCatalog";
import type { AduanaTax, AduanaTaxForm } from "@/types/aduanaCatalog";
import { aduanaNotice } from "@/utils/aduanaNotice";
import { hasFailed, notifySuccess } from "@/utils/request";

const SCREEN = "aduanaTaxes";
const CODE = /^[A-Za-z0-9_]{1,20}$/;
const headers = [
  { title: "Código", key: "code" },
  { title: "Nombre", key: "name" },
  { title: "Tasa", key: "rate", align: "end" },
  { title: "Base", key: "base", sortable: false },
  { title: "Por defecto", key: "applies_by_default", sortable: false },
  { title: "Activo", key: "active", sortable: false },
  { title: "Acciones", key: "actions", sortable: false, align: "end" },
] as const;
const resultHeaders = [
  { title: "Impuesto", key: "name", sortable: false },
  { title: "Cálculo", key: "formula", sortable: false },
  { title: "Monto", key: "amount", sortable: false, align: "end" },
] as const;

const store = useAduanaCatalogStore();
const pricingStore = usePricingStore();
const { taxes } = storeToRefs(store);
const { smAndDown, xs } = useDisplay();
const { can } = usePermissions();
const canCreate = can(SCREEN, "NUEVO");
const canEdit = can(SCREEN, "MODIFICAR");
const canDelete = can(SCREEN, "ELIMINAR");

const loading = shallowRef(false);
const onlyActive = ref(true);
const dialog = shallowRef(false);
const draft = ref<AduanaTaxForm>(emptyTaxForm());
const form = useTemplateRef("form");
const { saving, serverError, save } = useDialogSave(dialog, form, persist);
const isEditing = computed(() => Boolean(draft.value.id));

// Taxes on a concept were dropped on 2026-12-03; the ones saved before stay hidden.
const goodsTaxes = computed(() => taxes.value.filter((tax) => tax.scope === "GOODS"));
const shownTaxes = computed(() => goodsTaxes.value.filter((tax) => !onlyActive.value || tax.active));
const emptyText = computed(() =>
  canCreate ? "Aún no hay impuestos. Crea el primero con Nuevo impuesto." : "Aún no hay impuestos.",
);
const codeOf = (id: string) => taxes.value.find((tax) => String(tax.id) === id)?.code ?? id;
const baseOptions = computed(() => baseTaxOptions(goodsTaxes.value, draft.value));
const baseHint = computed(() =>
  !draft.value.components.length && !draft.value.base_tax_ids.length ? "Elige sobre qué se calcula el impuesto." : "",
);

const filled = (value: unknown) => value !== null && value !== undefined && String(value).trim() !== "";
const required = (message: string) => [(value: unknown) => filled(value) || message];
const codeRules = [
  (value: string) => filled(value) || "Escribe el código del impuesto.",
  (value: string) => CODE.test(value.trim()) || "El código admite letras, números y guion bajo, hasta 20 caracteres.",
];
const nameRules = required("Escribe el nombre del impuesto.");
const rateRules = [amountRule("Escribe la tasa del impuesto.")];

const simulation = ref({
  fob: 9000,
  freight: 850,
  insurance: 150,
  modality_id: null as number | null,
});
const cif = computed(() => Number(simulation.value.fob) + Number(simulation.value.freight) + Number(simulation.value.insurance));
const byDefault = (list: AduanaTax[]) =>
  Object.fromEntries(list.map((tax): [string, TaxOverride] => [String(tax.id), { applied: tax.applies_by_default }]));
const simulatedGoods = computed(() => goodsTaxesFor(taxes.value, simulation.value.modality_id));
const goodsResults = computed(() =>
  computeTaxes(
    simulatedGoods.value,
    {
      FOB: Number(simulation.value.fob),
      FREIGHT: Number(simulation.value.freight),
      INSURANCE: Number(simulation.value.insurance),
    },
    byDefault(simulatedGoods.value),
  ).filter((result) => result.applied),
);
const money = (value: number) => value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function load() {
  loading.value = true;
  const answer = await store.loadTaxes();
  loading.value = false;
  if (hasFailed(answer)) aduanaNotice("failure", { title: "No pudimos cargar los impuestos", text: answer.mensaje });
}

async function persist() {
  const answer = await store.saveTax(draft.value);
  if (!answer.estadoflag) return answer.mensaje;
  notifySuccess(answer.mensaje);
  await load();
  return null;
}

async function openDialog(tax: AduanaTax | null) {
  draft.value = tax ? taxFormFrom(tax) : emptyTaxForm();
  serverError.value = "";
  dialog.value = true;
  await nextTick();
  form.value?.resetValidation();
}

async function toggleActive(tax: AduanaTax) {
  const answer = await store.saveTax({ ...taxFormFrom(tax), active: !tax.active });
  if (answer.estadoflag) notifySuccess(answer.mensaje);
  else aduanaNotice("failure", { title: `No se ${tax.active ? "desactivó" : "activó"} el impuesto`, text: answer.mensaje });
  await load();
}

async function remove(tax: AduanaTax) {
  const { isConfirmed } = await aduanaNotice("loss", {
    title: `¿Eliminar el impuesto «${tax.name}»?`,
    text: "Ya no se calculará en las cotizaciones nuevas.",
    confirm: "Sí, eliminar",
    cancel: "Cancelar",
  });
  if (!isConfirmed) return;
  const answer = await store.removeTax(tax.id);
  if (answer.estadoflag) notifySuccess(answer.mensaje);
  else aduanaNotice("failure", { title: "No se eliminó el impuesto", text: answer.mensaje });
  await load();
}

onMounted(async () => {
  await Promise.all([load(), pricingStore.listModality.length ? null : pricingStore.getModality()]);
  simulation.value.modality_id ??= pricingStore.listModality[0]?.id ?? null;
});
</script>

<template>
  <div class="d-flex flex-column ga-4">
    <v-card class="px-3 px-sm-5 py-4">
      <div class="d-flex flex-wrap align-center ga-3 mb-4">
        <v-switch
          v-model="onlyActive"
          label="Solo activos"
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
          Nuevo impuesto
        </v-btn>
      </div>

      <v-data-table
        :headers="headers"
        :items="shownTaxes"
        item-value="id"
        :loading="loading"
        :mobile="smAndDown"
        loading-text="Cargando impuestos…"
        :no-data-text="emptyText"
        class="elevation-1"
      >
        <template #[`item.rate`]="{ item }">
          {{ Number(item.rate) }}%
        </template>
        <template #[`item.base`]="{ item }">
          {{ baseLabel(item.base, codeOf) }}
        </template>
        <template #[`item.applies_by_default`]="{ item }">
          {{ item.applies_by_default ? "Sí" : "Opcional" }}
        </template>
        <template #[`item.active`]="{ item }">
          <v-switch
            :model-value="item.active"
            :disabled="!canEdit"
            :aria-label="`${item.active ? 'Desactivar' : 'Activar'} ${item.name}`"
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
              :aria-label="`Editar ${item.name}`"
              @click="openDialog(item)"
            />
            <v-btn
              v-if="canDelete && !item.in_use"
              icon="mdi-delete"
              variant="text"
              size="small"
              color="error"
              :aria-label="`Eliminar ${item.name}`"
              @click="remove(item)"
            />
          </div>
        </template>
      </v-data-table>
    </v-card>

    <v-card class="px-3 px-sm-5 py-4">
      <v-card-title class="px-0 pt-0">
        Simulador
      </v-card-title>
      <v-card-subtitle class="px-0 pb-3 text-wrap">
        Prueba los impuestos activos con valores de ejemplo y compáralos con una liquidación real.
      </v-card-subtitle>
      <v-row density="compact">
        <v-col
          cols="12"
          sm="3"
        >
          <v-select
            id="aduana-tax-sim-modality"
            v-model="simulation.modality_id"
            :items="pricingStore.listModality"
            item-title="name"
            item-value="id"
            label="Sentido"
          />
        </v-col>
        <v-col
          cols="12"
          sm="3"
        >
          <v-text-field
            id="aduana-tax-sim-fob"
            v-model.number="simulation.fob"
            label="Valor de la mercancía"
            type="number"
            prefix="$"
          />
        </v-col>
        <v-col
          cols="6"
          sm="3"
        >
          <v-text-field
            id="aduana-tax-sim-freight"
            v-model.number="simulation.freight"
            label="Flete"
            type="number"
            prefix="$"
          />
        </v-col>
        <v-col
          cols="6"
          sm="3"
        >
          <v-text-field
            id="aduana-tax-sim-insurance"
            v-model.number="simulation.insurance"
            label="Seguro"
            type="number"
            prefix="$"
          />
        </v-col>
      </v-row>
      <v-row>
        <v-col cols="12">
          <p class="text-title-small mb-2">
            CIF {{ money(cif) }}
          </p>
          <v-data-table
            :headers="resultHeaders"
            :items="goodsResults"
            :mobile="smAndDown"
            no-data-text="No hay impuestos activos para este sentido."
            density="compact"
            hide-default-footer
            :items-per-page="-1"
          >
            <template #[`item.amount`]="{ item }">
              {{ money(item.amount) }}
            </template>
            <template #[`body.append`]>
              <tr class="font-weight-bold">
                <td colspan="2">
                  Total de tributos
                </td>
                <td class="text-end">
                  {{ money(sumTaxes(goodsResults)) }}
                </td>
              </tr>
            </template>
          </v-data-table>
        </v-col>
      </v-row>
    </v-card>

    <v-dialog
      v-model="dialog"
      max-width="760"
      :fullscreen="xs"
      scrollable
    >
      <v-form
        ref="form"
        @submit.prevent="save"
      >
        <v-card>
          <v-card-title class="pt-5 px-6">
            {{ isEditing ? "Editar impuesto" : "Nuevo impuesto" }}
          </v-card-title>
          <v-card-text class="px-6">
            <v-row density="compact">
              <v-col
                cols="12"
                sm="4"
              >
                <v-text-field
                  id="aduana-tax-code"
                  v-model="draft.code"
                  label="Código"
                  :rules="codeRules"
                  :maxlength="20"
                  hint="Ejemplo: IVA, AD_VALOREM"
                  persistent-hint
                />
              </v-col>
              <v-col
                cols="12"
                sm="8"
              >
                <v-text-field
                  id="aduana-tax-name"
                  v-model="draft.name"
                  label="Nombre"
                  :rules="nameRules"
                  :counter="100"
                  :maxlength="100"
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-text-field
                  id="aduana-tax-rate"
                  v-model="draft.rate"
                  label="Tasa"
                  type="number"
                  min="0"
                  suffix="%"
                  :rules="rateRules"
                />
              </v-col>
              <v-col
                cols="12"
                sm="8"
              >
                <v-select
                  id="aduana-tax-modality"
                  v-model="draft.modality_id"
                  :items="pricingStore.listModality"
                  item-title="name"
                  item-value="id"
                  label="Sentido"
                  hint="Vacío: importación y exportación."
                  persistent-hint
                  clearable
                />
              </v-col>
              <v-col cols="12">
                <p class="text-title-small mb-1">
                  Base del cálculo
                </p>
                <div class="d-flex flex-wrap ga-4">
                  <v-checkbox
                    v-for="component in TAX_COMPONENTS"
                    :key="component.value"
                    v-model="draft.components"
                    :value="component.value"
                    :label="component.title"
                    hide-details
                    density="compact"
                  />
                </div>
                <v-autocomplete
                  id="aduana-tax-base-taxes"
                  v-model="draft.base_tax_ids"
                  :items="baseOptions"
                  :item-title="taxOptionTitle"
                  item-value="id"
                  label="Más estos impuestos"
                  hint="Se calculan antes que este. Por ejemplo, el IGV suma el CIF y el AD_VALOREM."
                  persistent-hint
                  multiple
                  chips
                  closable-chips
                  class="mt-2"
                />
                <p
                  v-if="baseHint"
                  class="text-body-small text-warning mt-1"
                >
                  {{ baseHint }}
                </p>
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-checkbox
                  v-model="draft.rate_editable"
                  label="Tasa editable en la cotización"
                  hide-details
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-checkbox
                  v-model="draft.applies_by_default"
                  label="Aplica por defecto"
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
              {{ isEditing ? "Guardar cambios" : "Crear impuesto" }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-form>
    </v-dialog>
  </div>
</template>
