<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from "vue";
import type { Amount } from "@/types/aduanaQuote";
import { LENGTH_UNITS, WEIGHT_UNITS, pieceTotals, sumPieces, type CargoTotals } from "./aduanaQuoteCargo";
import { positive, required, wholeFrom } from "./aduanaQuoteFieldRules";

interface PieceDraft {
  packages: Amount;
  length: Amount;
  width: Amount;
  height: Amount;
  weightPerPackage: Amount;
  lengthUnit: number;
  weightUnit: number;
}

interface MeasuredRow extends Record<keyof CargoTotals, Amount> {
  measures: string;
  perPackage: string;
}

const open = defineModel<boolean>({ required: true });
const emit = defineEmits<{ apply: [totals: CargoTotals] }>();

const emptyPiece = (lengthUnit = 1, weightUnit = 1): PieceDraft => ({
  packages: null,
  length: null,
  width: null,
  height: null,
  weightPerPackage: null,
  lengthUnit,
  weightUnit,
});
const draft = ref<PieceDraft>(emptyPiece());
const rows = ref<MeasuredRow[]>([]);
const pieceForm = useTemplateRef("pieceForm");
const rowsForm = useTemplateRef("rowsForm");
const totals = computed(() => sumPieces(rows.value));
const unitRules = required("Elige la unidad.");
const packagesRules = wholeFrom(1, "Escribe un número entero de 1 o más.");
const measureRules = positive("Escribe un número mayor que 0.");
const titleOf = (units: typeof LENGTH_UNITS, value: number) => units.find((unit) => unit.value === value)?.title ?? "";

watch(open, (isOpen) => {
  if (!isOpen) return;
  draft.value = emptyPiece();
  rows.value = [];
});

async function calculate() {
  if (!(await pieceForm.value?.validate())?.valid) return;
  const { lengthUnit, weightUnit, ...piece } = draft.value;
  const measured = pieceTotals({
    packages: Number(piece.packages),
    length: Number(piece.length),
    width: Number(piece.width),
    height: Number(piece.height),
    weightPerPackage: Number(piece.weightPerPackage),
    lengthUnit,
    weightUnit,
  });
  rows.value = [
    ...rows.value,
    {
      ...measured,
      measures: `${piece.length} x ${piece.width} x ${piece.height} ${titleOf(LENGTH_UNITS, lengthUnit)}`,
      perPackage: `${piece.weightPerPackage} ${titleOf(WEIGHT_UNITS, weightUnit)}`,
    },
  ];
  draft.value = emptyPiece(lengthUnit, weightUnit);
  pieceForm.value?.resetValidation();
}

function removeRow(index: number) {
  rows.value = rows.value.filter((_, position) => position !== index);
}

async function accept() {
  if (!(await rowsForm.value?.validate())?.valid) return;
  emit("apply", totals.value);
  open.value = false;
}
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="720"
  >
    <v-card>
      <v-card-title class="calculator-title text-center">
        <h3>CALCULADORA VOLUMÉTRICA</h3>
      </v-card-title>
      <v-card-text>
        <v-container>
          <v-form
            ref="pieceForm"
            @submit.prevent="calculate"
          >
            <v-row>
              <v-col cols="4">
                <v-autocomplete
                  v-model="draft.lengthUnit"
                  density="compact"
                  :items="LENGTH_UNITS"
                  label="Longitud"
                  :rules="unitRules"
                />
              </v-col>
              <v-col cols="4">
                <v-autocomplete
                  v-model="draft.weightUnit"
                  density="compact"
                  :items="WEIGHT_UNITS"
                  label="Peso"
                  :rules="unitRules"
                />
              </v-col>
              <v-col cols="4">
                <v-text-field
                  v-model="draft.packages"
                  type="number"
                  min="1"
                  step="1"
                  label="N° Bultos"
                  density="compact"
                  :rules="packagesRules"
                />
              </v-col>
              <v-col
                cols="12"
                class="calculator-subtitle text-center"
              >
                <b>MEDIDAS POR CADA BULTO</b>
              </v-col>
              <v-col cols="3">
                <v-text-field
                  v-model="draft.length"
                  type="number"
                  min="0"
                  step="any"
                  label="Largo"
                  density="compact"
                  :rules="measureRules"
                />
              </v-col>
              <v-col cols="3">
                <v-text-field
                  v-model="draft.width"
                  type="number"
                  min="0"
                  step="any"
                  label="Ancho"
                  density="compact"
                  :rules="measureRules"
                />
              </v-col>
              <v-col cols="3">
                <v-text-field
                  v-model="draft.height"
                  type="number"
                  min="0"
                  step="any"
                  label="Alto"
                  density="compact"
                  :rules="measureRules"
                />
              </v-col>
              <v-col cols="3">
                <v-text-field
                  v-model="draft.weightPerPackage"
                  type="number"
                  min="0"
                  step="any"
                  label="Peso X Bulto"
                  density="compact"
                  :rules="measureRules"
                />
              </v-col>
              <v-col
                cols="12"
                class="text-end"
              >
                <v-btn
                  type="submit"
                  size="small"
                  color="#fb9514"
                  class="text-white"
                >
                  <b>Calcular</b>
                </v-btn>
              </v-col>
            </v-row>
          </v-form>
          <p class="my-2">
            Nota: Los valores de Peso y Volumen serán convertidos automáticamente al sistema MKS (Metros, Kilogramos,
            segundos) respectivamente.
          </p>
          <v-form
            v-if="rows.length"
            ref="rowsForm"
          >
            <v-table
              density="compact"
              class="elevation-1"
            >
              <thead class="bg-success text-white">
                <tr>
                  <th>#</th>
                  <th>Uni(s)</th>
                  <th>Medidas (L x A x H)</th>
                  <th>Peso x Bulto</th>
                  <th>Peso (Kg.)</th>
                  <th>Volumen (m³)</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(row, index) in rows"
                  :key="index"
                >
                  <td>{{ index + 1 }}</td>
                  <td class="calculator-field">
                    <v-text-field
                      v-model="row.packages"
                      type="number"
                      min="1"
                      variant="outlined"
                      density="compact"
                      aria-label="Unidades"
                      :rules="packagesRules"
                    />
                  </td>
                  <td>{{ row.measures }}</td>
                  <td>{{ row.perPackage }}</td>
                  <td class="calculator-field">
                    <v-text-field
                      v-model="row.weight_kg"
                      type="number"
                      min="0"
                      step="any"
                      variant="outlined"
                      density="compact"
                      aria-label="Peso en kilos"
                      :rules="measureRules"
                    />
                  </td>
                  <td class="calculator-field">
                    <v-text-field
                      v-model="row.volume_m3"
                      type="number"
                      min="0"
                      step="any"
                      variant="outlined"
                      density="compact"
                      aria-label="Volumen en metros cúbicos"
                      :rules="measureRules"
                    />
                  </td>
                  <td>
                    <v-btn
                      variant="text"
                      icon
                      size="small"
                      aria-label="Quitar medida"
                      @click="removeRow(index)"
                    >
                      <v-icon color="orange-darken-4">
                        mdi-delete-circle
                      </v-icon>
                    </v-btn>
                  </td>
                </tr>
                <tr>
                  <td>Total</td>
                  <td>{{ totals.packages }}</td>
                  <td />
                  <td />
                  <td>{{ totals.weight_kg }}</td>
                  <td>{{ totals.volume_m3 }}</td>
                  <td />
                </tr>
              </tbody>
            </v-table>
          </v-form>
        </v-container>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn
          color="success"
          size="small"
          :disabled="!rows.length"
          @click="accept"
        >
          Aceptar
        </v-btn>
        <v-btn
          color="red"
          size="small"
          @click="open = false"
        >
          Cerrar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.calculator-title {
  background-color: #64b5f6;
}

.calculator-subtitle {
  color: blue;
}

.calculator-field {
  min-width: 100px;
}
</style>
