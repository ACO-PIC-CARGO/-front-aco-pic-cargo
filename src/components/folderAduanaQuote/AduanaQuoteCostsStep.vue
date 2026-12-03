<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from "vue";
import { storeToRefs } from "pinia";
import Swal from "sweetalert2";
import moment from "moment";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { CostCandidate, QuoteLine, QuoteTax } from "@/types/aduanaQuote";
import { currencyFormat } from "@/utils/cotizacion";
import AduanaQuoteCostPanels from "./AduanaQuoteCostPanels.vue";
import AduanaQuoteLineDialog from "./AduanaQuoteLineDialog.vue";
import AduanaQuoteSalePanels from "./AduanaQuoteSalePanels.vue";
import AduanaQuoteTaxesDialog from "./AduanaQuoteTaxesDialog.vue";
import AduanaQuoteTaxTable from "./AduanaQuoteTaxTable.vue";
import { optionalWholeFrom, required } from "./aduanaQuoteFieldRules";
import { cifOf, goodsComponents, lineFromCandidate, optionSections } from "./aduanaQuoteLines";
import { toNumber } from "./aduanaQuoteQuantity";

const emit = defineEmits<{ compare: []; notes: [] }>();

const store = useAduanaQuoteStore();
const { saved, readonly, options, usedOptions, currentOption: option, currentTotals: totals, currentNumber, selling, cargo, setup } =
  storeToRefs(store);
const optionForm = useTemplateRef("optionForm");
const taxesBlock = useTemplateRef<HTMLElement>("taxesBlock");
/** Options whose costs were opened, and the ones whose sections were all shown; a saved quote's options start as both. */
const savedNumbers = options.value.map((item) => item.number);
const openedOptions = ref([...savedNumbers]);
const reviewedOptions = ref([...savedNumbers]);
const taxesShown = shallowRef(savedNumbers.length > 0);

const validityRules = [
  ...required("Elige la vigencia."),
  (value: unknown) => String(value) >= moment().format("YYYY-MM-DD") || "Elige una fecha desde hoy.",
];
const transitRules = optionalWholeFrom(0, "Escribe los días como un número entero de 0 o más, o deja el campo vacío.");

const isOpened = computed(() => openedOptions.value.includes(option.value?.number ?? 0));
const isReviewed = computed(() => reviewedOptions.value.includes(option.value?.number ?? 0));
const sections = computed(() =>
  option.value ? optionSections(option.value, store.services, store.candidates, store.context) : [],
);
const page = computed({
  get: () => usedOptions.value.findIndex((item) => item.number === option.value?.number) + 1,
  set: (value) => {
    currentNumber.value = usedOptions.value[value - 1]?.number ?? currentNumber.value;
  },
});
const isLastPage = computed(() => page.value === usedOptions.value.length);
const baseRows = computed(() => [
  { code: "VALOR", description: "VALOR DE LA MERCANCÍA", amount: toNumber(cargo.value.fob) },
  { code: "FLETE", description: "FLETE", amount: toNumber(cargo.value.freight) },
  { code: "SEGURO", description: "SEGURO", amount: toNumber(cargo.value.insurance) },
  { code: "CIF", description: "TOTAL CIF", amount: cifOf(cargo.value) },
]);

// A removed option's number can be given to a new one, which starts from its first step.
watch(
  () => options.value.map((item) => item.number),
  (numbers) => {
    openedOptions.value = openedOptions.value.filter((number) => numbers.includes(number));
    reviewedOptions.value = reviewedOptions.value.filter((number) => numbers.includes(number));
  },
);

async function openCosts() {
  if (!option.value || !(await optionForm.value?.validate())?.valid) return;
  openedOptions.value.push(option.value.number);
}

async function chooseNext() {
  const current = option.value;
  if (!current) return;
  const single = options.value.length === 1;
  const nextNumber = Math.max(...options.value.map((item) => item.number)) + 1;
  const choice = await Swal.fire({
    icon: "question",
    width: 1000,
    html: "<h1>¿Quieres agregar una nueva opción de costos o ir a la venta al cliente final?</h1>",
    allowEnterKey: false,
    allowOutsideClick: false,
    confirmButtonColor: "green",
    denyButtonColor: "#3363A2",
    confirmButtonText: `<h1>Agregar Costos - Opción ${nextNumber}</h1>`,
    denyButtonText: single ? "<h1>Ir a la venta del cliente final</h1>" : "<h1>Ir a la comparativa</h1>",
    showDenyButton: true,
    showCloseButton: true,
  });
  if (choice.isConfirmed) store.addOption(current);
  else if (choice.isDenied && single) selling.value = true;
  else if (choice.isDenied) emit("compare");
}

async function showTaxes() {
  taxesShown.value = true;
  await nextTick();
  taxesBlock.value?.scrollIntoView({ behavior: "smooth", block: "start" });
}

const lineDialog = shallowRef(false);
const editingLine = shallowRef<QuoteLine | null>(null);

function editLine(line: QuoteLine | null) {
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

function addOptional(candidate: CostCandidate) {
  const current = option.value;
  if (current) current.lines = [...current.lines, lineFromCandidate(candidate, setup.value.taxes)];
}

async function removeLine(line: QuoteLine) {
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    titleText: `¿Quitar «${line.concept}»?`,
    text: "Se quita de los costos y de las ventas de esta opción.",
    showCancelButton: true,
    confirmButtonText: "Quitar",
    cancelButtonText: "Cancelar",
  });
  const current = option.value;
  if (isConfirmed && current) current.lines = current.lines.filter((item) => item.key !== line.key);
}

const taxesDialog = shallowRef(false);
const taxedLine = shallowRef<QuoteLine | null>(null);

function editTaxes(line: QuoteLine) {
  taxedLine.value = line;
  taxesDialog.value = true;
}

function changeTaxes(taxes: QuoteTax[]) {
  if (taxedLine.value) taxedLine.value.taxes = taxes;
}
</script>

<template>
  <v-container fluid>
    <v-card
      v-if="option && totals"
      class="px-5 pb-4"
    >
      <h1>OPCIÓN COSTOS {{ option.number }}</h1>
      <v-form ref="optionForm">
        <v-row>
          <v-col
            v-if="saved"
            cols="12"
            sm="6"
            lg="4"
          >
            <v-text-field
              :model-value="saved.created_on"
              type="date"
              label="Fecha de Registro de Cotización"
              readonly
            />
          </v-col>
          <v-col
            cols="12"
            sm="6"
            :lg="selling ? 4 : 2"
          >
            <v-text-field
              v-model="option.valid_until"
              type="date"
              :label="`Fecha Validez de la Opción ${option.number}`"
              :rules="validityRules"
            />
          </v-col>
          <v-col
            cols="12"
            sm="6"
            :lg="selling ? 4 : 2"
          >
            <v-text-field
              v-model="option.transit_days"
              type="number"
              min="0"
              :label="`Tiempo en tránsito de la Opción ${option.number}`"
              :rules="transitRules"
            />
          </v-col>
          <v-col
            v-if="!selling && !isOpened"
            cols="12"
            lg="8"
          >
            <v-btn
              class="costs-step__button ma-1"
              color="#3363A2"
              size="x-large"
              @click="openCosts"
            >
              INGRESAR COSTOS OPCIÓN {{ option.number }}
            </v-btn>
            <v-btn
              v-if="options.length > 1"
              class="costs-step__button ma-1"
              color="red"
              size="x-large"
              @click="store.removeOption(option.number)"
            >
              CANCELAR
            </v-btn>
          </v-col>
        </v-row>
      </v-form>

      <v-container
        v-if="!selling && isOpened"
        fluid
      >
        <AduanaQuoteCostPanels
          :key="option.number"
          :sections="sections"
          :total="totals.cost"
          :step-by-step="!isReviewed"
          @create="editLine(null)"
          @edit="editLine"
          @remove="removeLine"
          @add-optional="addOptional"
          @reviewed="reviewedOptions.push(option.number)"
        />
        <div
          v-if="isReviewed || !sections.length"
          class="text-end"
        >
          <v-btn
            color="#3363A2"
            @click="chooseNext"
          >
            GUARDAR COSTOS OPCIÓN {{ option.number }}
          </v-btn>
        </div>
      </v-container>

      <template v-else-if="selling">
        <v-pagination
          v-model="page"
          :length="usedOptions.length"
          rounded
        />
        <v-row>
          <v-col
            cols="12"
            lg="6"
          >
            <AduanaQuoteCostPanels
              :key="`costs-${option.number}`"
              :sections="sections"
              :total="totals.cost"
              :step-by-step="false"
              @create="editLine(null)"
              @edit="editLine"
              @remove="removeLine"
              @add-optional="addOptional"
            />
          </v-col>
          <v-col
            cols="12"
            lg="6"
          >
            <AduanaQuoteSalePanels
              :key="`sales-${option.number}`"
              :sections="sections"
              :total="totals.sale"
              @create="editLine(null)"
              @remove="removeLine"
              @taxes="editTaxes"
            />
          </v-col>
        </v-row>
        <div
          v-if="!taxesShown"
          class="text-end"
        >
          <v-btn
            color="#3363A2"
            @click="showTaxes"
          >
            Continuar Impuesto
          </v-btn>
        </div>
        <div
          v-else
          ref="taxesBlock"
        >
          <v-row>
            <v-col
              cols="12"
              lg="8"
            >
              <h3 class="text-center mb-3">
                Impuestos de Aduana
              </h3>
              <v-expansion-panels
                :key="`taxes-${option.number}`"
                class="my-1"
                :model-value="0"
              >
                <v-expansion-panel>
                  <v-expansion-panel-title color="#90CAF9">
                    <span>
                      Impuestos Opción - {{ option.number }} : <b>{{ currencyFormat(totals.goodsTaxes) }}</b>
                    </span>
                  </v-expansion-panel-title>
                  <v-expansion-panel-text>
                    <AduanaQuoteTaxTable
                      v-model="option.goods_taxes"
                      scope="GOODS"
                      :components="goodsComponents(cargo)"
                      :base-rows="baseRows"
                    />
                  </v-expansion-panel-text>
                </v-expansion-panel>
              </v-expansion-panels>
            </v-col>
            <v-col
              cols="12"
              lg="4"
            >
              <h3 class="text-center mb-3">
                Total a Pagar
              </h3>
              <v-table
                density="compact"
                class="elevation-1 my-1"
              >
                <tbody>
                  <tr>
                    <td>Ventas</td>
                    <td class="text-end">
                      {{ currencyFormat(totals.sale) }}
                    </td>
                  </tr>
                  <tr>
                    <td>Impuestos de los conceptos</td>
                    <td class="text-end">
                      {{ currencyFormat(totals.conceptTaxes) }}
                    </td>
                  </tr>
                  <tr>
                    <td>Impuestos de aduana</td>
                    <td class="text-end">
                      {{ currencyFormat(totals.goodsTaxes) }}
                    </td>
                  </tr>
                  <tr class="costs-step__total">
                    <td><b>TOTAL</b></td>
                    <td class="text-end">
                      <b>{{ currencyFormat(totals.total) }}</b>
                    </td>
                  </tr>
                </tbody>
              </v-table>
            </v-col>
          </v-row>
        </div>
        <div
          v-if="!readonly"
          class="d-flex flex-wrap justify-space-between ga-2 mt-4"
        >
          <v-btn
            v-if="options.length > 1"
            @click="emit('compare')"
          >
            Regresar a la comparativa
          </v-btn>
          <v-btn
            v-else
            @click="selling = false"
          >
            Regresar a los costos
          </v-btn>
          <v-btn
            v-if="taxesShown && isLastPage"
            color="success"
            @click="emit('notes')"
          >
            IR A NOTAS DE COSTOS
          </v-btn>
        </div>
      </template>
    </v-card>
    <p v-else-if="readonly">
      Esta cotización aún no tiene costos.
    </p>

    <AduanaQuoteLineDialog
      v-model="lineDialog"
      :line="editingLine"
      @save="saveLine"
    />
    <AduanaQuoteTaxesDialog
      v-model="taxesDialog"
      :line="taxedLine"
      @change="changeTaxes"
    />
  </v-container>
</template>

<style scoped>
.costs-step__button {
  font-size: 1.5rem;
}

.costs-step__total {
  background: #bbdefb;
  color: #0d47a1;
}
</style>
