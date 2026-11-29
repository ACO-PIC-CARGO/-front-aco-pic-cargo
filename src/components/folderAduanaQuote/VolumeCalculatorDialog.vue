<script setup lang="ts">
import { computed, ref, useTemplateRef } from "vue";
import { useDisplay } from "vuetify";
import { LENGTH_UNITS, WEIGHT_UNITS, pieceTotals, type PieceRow } from "./aduanaQuoteCargo";
import { positive, wholeFrom } from "./aduanaQuoteFieldRules";

type Measure = string | number | null;
interface PieceDraft {
  packages: Measure;
  length: Measure;
  width: Measure;
  height: Measure;
  weightPerPackage: Measure;
  lengthUnit: number;
  weightUnit: number;
}

const open = defineModel<boolean>({ required: true });
const emit = defineEmits<{ apply: [totals: ReturnType<typeof pieceTotals>] }>();

const { xs } = useDisplay();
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
const rows = ref<PieceRow[]>([]);
const form = useTemplateRef("form");
const totals = computed(() => pieceTotals(rows.value));
const packagesRules = wholeFrom(1, "Escribe un número entero de 1 o más.");
const measureRules = positive("Escribe un número mayor que cero.");
const titleOf = (units: { value: number; title: string }[], value: number) => units.find((unit) => unit.value === value)?.title ?? "";

async function add() {
  if (!(await form.value?.validate())?.valid) return;
  const piece = draft.value;
  rows.value = [
    ...rows.value,
    {
      packages: Number(piece.packages),
      length: Number(piece.length),
      width: Number(piece.width),
      height: Number(piece.height),
      weightPerPackage: Number(piece.weightPerPackage),
      lengthUnit: piece.lengthUnit,
      weightUnit: piece.weightUnit,
    },
  ];
  draft.value = emptyPiece(piece.lengthUnit, piece.weightUnit);
  form.value?.resetValidation();
}

function remove(index: number) {
  rows.value = rows.value.filter((_, position) => position !== index);
}

function apply() {
  emit("apply", totals.value);
  rows.value = [];
  open.value = false;
}
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="900"
    :fullscreen="xs"
  >
    <v-card>
      <v-card-title class="pt-5 px-6">
        Calculadora volumétrica
      </v-card-title>
      <v-card-text class="px-6">
        <v-form
          ref="form"
          @submit.prevent="add"
        >
          <v-row density="compact">
            <v-col
              cols="6"
              sm="2"
            >
              <v-text-field
                v-model="draft.packages"
                label="Bultos"
                type="number"
                min="1"
                :rules="packagesRules"
              />
            </v-col>
            <v-col
              cols="6"
              sm="2"
            >
              <v-text-field
                v-model="draft.length"
                label="Largo"
                type="number"
                min="0"
                :rules="measureRules"
              />
            </v-col>
            <v-col
              cols="6"
              sm="2"
            >
              <v-text-field
                v-model="draft.width"
                label="Ancho"
                type="number"
                min="0"
                :rules="measureRules"
              />
            </v-col>
            <v-col
              cols="6"
              sm="2"
            >
              <v-text-field
                v-model="draft.height"
                label="Alto"
                type="number"
                min="0"
                :rules="measureRules"
              />
            </v-col>
            <v-col
              cols="12"
              sm="4"
            >
              <v-select
                v-model="draft.lengthUnit"
                :items="LENGTH_UNITS"
                label="Unidad de longitud"
              />
            </v-col>
            <v-col
              cols="6"
              sm="4"
            >
              <v-text-field
                v-model="draft.weightPerPackage"
                label="Peso por bulto"
                type="number"
                min="0"
                :rules="measureRules"
              />
            </v-col>
            <v-col
              cols="6"
              sm="4"
            >
              <v-select
                v-model="draft.weightUnit"
                :items="WEIGHT_UNITS"
                label="Unidad de peso"
              />
            </v-col>
            <v-col
              cols="12"
              sm="4"
              class="d-flex align-center"
            >
              <v-btn
                type="submit"
                color="primary"
                variant="tonal"
                prepend-icon="mdi-plus"
                block
              >
                Agregar medida
              </v-btn>
            </v-col>
          </v-row>
        </v-form>
        <v-table
          v-if="rows.length"
          density="compact"
          class="mt-2"
        >
          <thead>
            <tr>
              <th>Bultos</th>
              <th>Medidas</th>
              <th>Peso por bulto</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, index) in rows"
              :key="index"
            >
              <td>{{ row.packages }}</td>
              <td>{{ row.length }} × {{ row.width }} × {{ row.height }} {{ titleOf(LENGTH_UNITS, row.lengthUnit) }}</td>
              <td>{{ row.weightPerPackage }} {{ titleOf(WEIGHT_UNITS, row.weightUnit) }}</td>
              <td class="text-end">
                <v-btn
                  icon="mdi-delete"
                  variant="text"
                  size="small"
                  color="error"
                  aria-label="Quitar medida"
                  @click="remove(index)"
                />
              </td>
            </tr>
          </tbody>
        </v-table>
        <p class="text-body-small mt-3">
          Total: {{ totals.packages }} bultos · {{ totals.weight_kg }} kg · {{ totals.volume_m3 }} m³
        </p>
      </v-card-text>
      <v-card-actions class="px-6 pb-5">
        <v-spacer />
        <v-btn
          variant="text"
          @click="open = false"
        >
          Cancelar
        </v-btn>
        <v-btn
          color="success"
          variant="flat"
          :disabled="!rows.length"
          @click="apply"
        >
          Usar estos totales
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
