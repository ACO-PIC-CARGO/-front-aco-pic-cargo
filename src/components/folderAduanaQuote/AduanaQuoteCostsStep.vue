<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { storeToRefs } from "pinia";
import Swal from "sweetalert2";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import { amountRule } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { BILLING_NATURES, type BillingNature } from "@/types/aduanaCatalog";
import type { CostCandidate, QuoteLine, QuoteTax } from "@/types/aduanaQuote";
import AduanaQuoteLineDialog from "./AduanaQuoteLineDialog.vue";
import AduanaQuoteTaxesDialog from "./AduanaQuoteTaxesDialog.vue";
import { optionalWholeFrom } from "./aduanaQuoteFieldRules";
import { money } from "./aduanaQuoteFormat";
import { goodsComponents, lineFromCandidate, lineTotals, optionTotals, taxResults } from "./aduanaQuoteLines";
import { multiplierFor, toNumber } from "./aduanaQuoteQuantity";

const store = useAduanaQuoteStore();
const { options, services, candidates, setup, context, cargo, header } = storeToRefs(store);
const tab = shallowRef(0);
const option = computed(() => options.value[tab.value] ?? options.value[0] ?? null);
const priceRules = [amountRule("Escribe un número de 0 o más.")];
const transitRules = optionalWholeFrom(0, "Escribe los días como un número entero de 0 o más, o deja el campo vacío.");
const validityRules = [(value: unknown) => Boolean(value) || "Elige la vigencia."];

const natureTitle = (value: BillingNature) => BILLING_NATURES.find((item) => item.value === value)?.title ?? value;
const basisLabel = (line: QuoteLine) => {
  if (line.basis === "QUANTITY") return line.quantity_unit ?? "Cantidad";
  if (line.basis === "TARIFF_LINE") return `Línea arancelaria (incluye ${line.included_lines ?? 0})`;
  return multiplierFor(setup.value.multipliers, String(line.multiplier_code), header.value.shipment_id)?.name ?? `Multiplicador ${line.multiplier_code}`;
};
const totalsOf = (line: QuoteLine) => lineTotals(line, context.value);
const appliedTaxes = (line: QuoteLine) =>
  taxResults(line.taxes, { LINE_AMOUNT: totalsOf(line).sale_total }).filter((result) => result.applied);

const groups = computed(() => {
  const current = option.value;
  if (!current) return [];
  return services.value
    .filter((service) => service.included)
    .map((service) => ({
      service,
      lines: current.lines.filter((line) => String(line.service_id) === String(service.service_id)),
      optional: candidates.value.filter(
        (candidate) =>
          !candidate.preloaded &&
          String(candidate.service_id) === String(service.service_id) &&
          !current.lines.some((line) => String(line.predefined_cost_id) === String(candidate.id)),
      ),
    }));
});
const totals = computed(() => (option.value ? optionTotals(option.value, context.value) : null));

const lineDialog = shallowRef(false);
const editingLine = shallowRef<QuoteLine | null>(null);

function openLine(line: QuoteLine | null) {
  editingLine.value = line;
  lineDialog.value = true;
}

function saveLine(line: QuoteLine) {
  const current = option.value;
  if (!current) return;
  store.includeService(line.service_id);
  current.lines = current.lines.some((item) => item.key === line.key)
    ? current.lines.map((item) => (item.key === line.key ? line : item))
    : [...current.lines, line];
}

function addFromCatalog(candidate: CostCandidate) {
  const current = option.value;
  if (current) current.lines = [...current.lines, lineFromCandidate(candidate, setup.value.taxes)];
}

async function removeLine(line: QuoteLine) {
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    titleText: `¿Quitar el costo «${line.concept}»?`,
    text: "Solo se quita de esta opción.",
    showCancelButton: true,
    confirmButtonText: "Quitar",
    cancelButtonText: "Cancelar",
  });
  const current = option.value;
  if (isConfirmed && current) current.lines = current.lines.filter((item) => item.key !== line.key);
}

const taxDialog = shallowRef(false);
const taxLine = shallowRef<QuoteLine | null>(null);
const dialogTaxes = computed<QuoteTax[]>({
  get: () => (taxLine.value ? taxLine.value.taxes : (option.value?.goods_taxes ?? [])),
  set: (taxes) => {
    if (taxLine.value) taxLine.value.taxes = taxes;
    else if (option.value) option.value.goods_taxes = taxes;
  },
});
const dialogTitle = computed(() => (taxLine.value ? `Impuestos de «${taxLine.value.concept}»` : "Impuestos a la mercancía"));
const dialogComponents = computed(() =>
  taxLine.value ? { LINE_AMOUNT: totalsOf(taxLine.value).sale_total } : goodsComponents(cargo.value),
);

function openTaxes(line: QuoteLine | null) {
  taxLine.value = line;
  taxDialog.value = true;
}

function addOption() {
  if (!option.value) return;
  store.addOption(option.value);
  tab.value = options.value.length - 1;
}

async function removeOption() {
  const current = option.value;
  if (!current) return;
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    titleText: `¿Quitar la opción ${current.number}?`,
    text: "Se pierden sus costos e impuestos.",
    showCancelButton: true,
    confirmButtonText: "Quitar opción",
    cancelButtonText: "Cancelar",
  });
  if (!isConfirmed) return;
  store.removeOption(current.number);
  tab.value = 0;
}
</script>

<template>
  <div v-if="option">
    <div class="d-flex flex-wrap align-center ga-2 mb-3">
      <v-tabs
        v-model="tab"
        color="primary"
        density="compact"
      >
        <v-tab
          v-for="(item, index) in options"
          :key="item.number"
          :value="index"
        >
          Opción {{ item.number }}
        </v-tab>
      </v-tabs>
      <v-spacer />
      <v-btn
        color="primary"
        variant="tonal"
        prepend-icon="mdi-content-copy"
        @click="addOption"
      >
        Nueva opción
      </v-btn>
      <v-btn
        v-if="options.length > 1"
        color="error"
        variant="text"
        prepend-icon="mdi-delete"
        @click="removeOption"
      >
        Quitar opción
      </v-btn>
    </div>

    <v-row
      density="compact"
      class="mb-2"
    >
      <v-col
        cols="12"
        sm="4"
      >
        <FormatFecha
          v-model="option.valid_until"
          label="Vigencia hasta"
          :rules="validityRules"
          outlined
          dense
        />
      </v-col>
      <v-col
        cols="12"
        sm="4"
      >
        <v-text-field
          v-model="option.transit_days"
          label="Tiempo de tránsito (días)"
          type="number"
          min="0"
          :rules="transitRules"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="4"
        class="d-flex flex-wrap justify-end ga-2"
      >
        <v-btn
          color="primary"
          variant="tonal"
          prepend-icon="mdi-percent-outline"
          @click="openTaxes(null)"
        >
          Impuestos a la mercancía
        </v-btn>
        <v-btn
          color="success"
          prepend-icon="mdi-plus"
          @click="openLine(null)"
        >
          Nuevo costo
        </v-btn>
      </v-col>
    </v-row>

    <v-alert
      v-if="!groups.length"
      type="info"
      variant="tonal"
      class="mb-3"
      text="No hay servicios marcados. Marca servicios en Datos de la carga o agrega un costo con Nuevo costo."
    />

    <v-card
      v-for="group in groups"
      :key="String(group.service.service_id)"
      variant="outlined"
      class="mb-3"
    >
      <div class="d-flex flex-wrap align-center ga-2 px-4 pt-3">
        <div class="text-title-small">
          {{ group.service.name }}
        </div>
        <v-spacer />
        <v-menu v-if="group.optional.length">
          <template #activator="{ props: menu }">
            <v-btn
              v-bind="menu"
              size="small"
              variant="tonal"
              prepend-icon="mdi-plus"
            >
              Agregar concepto del catálogo
            </v-btn>
          </template>
          <v-list density="compact">
            <v-list-item
              v-for="candidate in group.optional"
              :key="String(candidate.id)"
              :title="candidate.concept"
              @click="addFromCatalog(candidate)"
            />
          </v-list>
        </v-menu>
      </div>
      <p
        v-if="!group.lines.length"
        class="text-body-small text-medium-emphasis px-4 py-3"
      >
        Este servicio aún no tiene costos en esta opción.
      </p>
      <v-table
        v-else
        density="compact"
      >
        <thead>
          <tr>
            <th>Concepto</th>
            <th>Base</th>
            <th>Cantidad</th>
            <th>Costo unit.</th>
            <th>Venta unit.</th>
            <th class="text-end">
              Mínimo
            </th>
            <th class="text-end">
              Costo
            </th>
            <th class="text-end">
              Venta
            </th>
            <th>Impuestos</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="line in group.lines"
            :key="line.key"
          >
            <td>
              <div>{{ line.concept }}</div>
              <div class="text-body-small text-medium-emphasis">
                {{ natureTitle(line.billing_nature) }}<span v-if="line.provider"> · {{ line.provider }}</span>
              </div>
            </td>
            <td class="text-body-small">
              {{ basisLabel(line) }}
            </td>
            <td style="min-width: 110px">
              <v-text-field
                v-if="line.basis === 'QUANTITY'"
                v-model="line.quantity"
                type="number"
                min="0"
                :rules="priceRules"
                hide-details="auto"
                density="compact"
                variant="outlined"
              />
              <span v-else>{{ totalsOf(line).quantity }}</span>
            </td>
            <td style="min-width: 120px">
              <v-text-field
                v-model="line.unit_cost"
                type="number"
                min="0"
                :rules="priceRules"
                hide-details="auto"
                density="compact"
                variant="outlined"
              />
            </td>
            <td style="min-width: 120px">
              <v-text-field
                v-model="line.unit_sale"
                type="number"
                min="0"
                :rules="priceRules"
                hide-details="auto"
                density="compact"
                variant="outlined"
              />
            </td>
            <td class="text-end">
              {{ line.use_minimum ? money(toNumber(line.minimum)) : "—" }}
            </td>
            <td class="text-end">
              {{ money(totalsOf(line).cost_total) }}
            </td>
            <td class="text-end">
              {{ money(totalsOf(line).sale_total) }}
            </td>
            <td>
              <v-chip
                v-for="result in appliedTaxes(line)"
                :key="result.id"
                size="x-small"
                class="me-1"
                :color="result.amount < 0 ? 'warning' : 'primary'"
                variant="tonal"
                @click="openTaxes(line)"
              >
                {{ result.code }} {{ money(result.amount) }}
              </v-chip>
              <v-btn
                size="x-small"
                variant="text"
                icon="mdi-percent-outline"
                aria-label="Editar impuestos del costo"
                @click="openTaxes(line)"
              />
            </td>
            <td class="text-end text-no-wrap">
              <v-btn
                icon="mdi-pencil"
                variant="text"
                size="small"
                color="warning"
                aria-label="Editar costo"
                @click="openLine(line)"
              />
              <v-btn
                icon="mdi-delete"
                variant="text"
                size="small"
                color="error"
                aria-label="Quitar costo"
                @click="removeLine(line)"
              />
            </td>
          </tr>
        </tbody>
      </v-table>
    </v-card>

    <v-card
      v-if="totals"
      variant="tonal"
      class="pa-4"
    >
      <v-row density="compact">
        <v-col
          cols="6"
          sm="2"
        >
          <div class="text-body-small">
            Costo
          </div>
          <div class="text-title-small">
            {{ money(totals.cost) }}
          </div>
        </v-col>
        <v-col
          cols="6"
          sm="2"
        >
          <div class="text-body-small">
            Venta
          </div>
          <div class="text-title-small">
            {{ money(totals.sale) }}
          </div>
        </v-col>
        <v-col
          cols="6"
          sm="2"
        >
          <div class="text-body-small">
            Ganancia
          </div>
          <div class="text-title-small">
            {{ money(totals.profit) }}
          </div>
        </v-col>
        <v-col
          cols="6"
          sm="2"
        >
          <div class="text-body-small">
            Impuestos de conceptos
          </div>
          <div class="text-title-small">
            {{ money(totals.conceptTaxes) }}
          </div>
        </v-col>
        <v-col
          cols="6"
          sm="2"
        >
          <div class="text-body-small">
            Impuestos a la mercancía
          </div>
          <div class="text-title-small">
            {{ money(totals.goodsTaxes) }}
          </div>
        </v-col>
        <v-col
          cols="6"
          sm="2"
        >
          <div class="text-body-small">
            Total a pagar
          </div>
          <div class="text-title-small">
            {{ money(totals.total) }}
          </div>
        </v-col>
      </v-row>
    </v-card>

    <AduanaQuoteLineDialog
      v-model="lineDialog"
      :line="editingLine"
      @save="saveLine"
    />
    <AduanaQuoteTaxesDialog
      v-model="taxDialog"
      v-model:taxes="dialogTaxes"
      :title="dialogTitle"
      :scope="taxLine ? 'CONCEPT' : 'GOODS'"
      :components="dialogComponents"
      :catalog="setup.taxes"
    />
  </div>
</template>
