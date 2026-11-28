<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { calendarDateLabel } from "@/components/HouseFile/houseTrackingFormat";
import { useAppStore } from "@/stores/app";
import { COMPARISON_LABELS, comparisonRow, containerRows } from "./quoteUpdateComparison";
import type { QuoteContainerLine, QuoteUpdateComparisonRow, QuoteUpdateRequestForm } from "@/types/quoteUpdateRequest";

export interface QuoteUpdateOriginal {
  peso: number | null;
  volumen: number | null;
  monto: number | null;
  valid_until: string | null;
  /** FCL: the quote's containers; then peso and volumen are not asked. */
  contenedores?: QuoteContainerLine[] | null;
}

const props = defineProps<{ original: QuoteUpdateOriginal; readonly?: boolean; minValidUntil?: string | null; fcl?: boolean }>();
const form = defineModel<QuoteUpdateRequestForm>({ required: true });

const appStore = useAppStore();
const COMMENT_MAX = 300;
const KEYS = computed<QuoteUpdateComparisonRow["key"][]>(() => (props.fcl ? ["monto"] : ["peso", "volumen", "monto"]));

const rows = computed(() => KEYS.value.map((key) => comparisonRow(key, props.original[key], form.value[key])));
const containers = computed(() => containerRows(props.original.contenedores, form.value.contenedores));
const hasContainers = computed(() => form.value.contenedores.some((line) => Number(line.cantidad) > 0));
const newContainer = ref<number | null>(null);
const addableContainers = computed(() =>
  appStore.itemsContainers.filter((item) => !containers.value.some((row) => row.id_containers === item.id)),
);

const positive = (value: unknown) => (value !== null && value !== "" && Number(value) > 0) || "Ingresa un valor mayor que 0.";
const quantity = (value: unknown) =>
  (value !== null && value !== "" && Number.isInteger(Number(value)) && Number(value) >= 0) || "Cantidad entera de 0 o más.";
const laterDate = (value: string | null) =>
  !value || !props.minValidUntil || value > props.minValidUntil || `Debe ser posterior al ${calendarDateLabel(props.minValidUntil)}.`;
const dateRules = [(value: string | null) => !!value || "Ingresa la vigencia para Operaciones.", laterDate];

onMounted(() => {
  if (props.fcl && !props.readonly && !appStore.itemsContainers.length) appStore._getContainers();
});

function setNumber(key: QuoteUpdateComparisonRow["key"], value: string) {
  form.value[key] = value === "" ? null : Number(value);
}

function setQuantity(row: { id_containers: number; name: string }, value: string) {
  const cantidad = value === "" ? 0 : Number(value);
  const line = form.value.contenedores.find((item) => item.id_containers === row.id_containers);
  if (line) line.cantidad = cantidad;
  else form.value.contenedores.push({ id_containers: row.id_containers, name: row.name, cantidad });
}

function addContainer(id: number | null) {
  const item = appStore.itemsContainers.find((container) => container.id === id);
  if (item) form.value.contenedores.push({ id_containers: item.id, name: item.name, cantidad: 1 });
  newContainer.value = null;
}
</script>

<template>
  <div class="quote-update-fields">
    <v-row
      dense
      class="d-none d-md-flex"
    >
      <v-col md="4">
        <div class="quote-update-fields__head quote-update-fields__head--original">
          <v-icon
            icon="mdi-file-document-outline"
            size="18"
          />
          Datos de la Cotización (original)
        </div>
      </v-col>
      <v-col md="4">
        <div class="quote-update-fields__head quote-update-fields__head--update">
          <v-icon
            icon="mdi-pencil-outline"
            size="18"
          />
          Datos de la Actualización
        </div>
      </v-col>
      <v-col md="4">
        <div class="quote-update-fields__head quote-update-fields__head--difference">
          <v-icon
            icon="mdi-scale-balance"
            size="18"
          />
          Diferencia
        </div>
      </v-col>
    </v-row>

    <!-- FCL: contenedores (tipo y cantidad) en lugar de peso y volumen. -->
    <template v-if="fcl">
      <v-row
        v-for="row in containers"
        :key="row.id_containers"
        dense
        class="mt-1"
      >
        <v-col
          cols="12"
          md="4"
        >
          <div class="quote-update-fields__label">
            Contenedor en Cotización · {{ row.name }}
          </div>
          <v-text-field
            :model-value="row.original"
            variant="solo-filled"
            flat
            density="compact"
            readonly
            hide-details
          />
        </v-col>
        <v-col
          cols="12"
          md="4"
        >
          <div class="quote-update-fields__label">
            Cantidad Final · {{ row.name }} <span
              v-if="!readonly"
              class="text-error"
            >*</span>
          </div>
          <v-text-field
            v-if="!readonly"
            :model-value="row.requested"
            type="number"
            min="0"
            step="1"
            variant="outlined"
            density="compact"
            hide-details="auto"
            :rules="[quantity]"
            @update:model-value="(value: string) => setQuantity(row, value)"
          />
          <v-text-field
            v-else
            :model-value="row.requested"
            variant="outlined"
            density="compact"
            readonly
            hide-details
          />
        </v-col>
        <v-col
          cols="12"
          md="4"
        >
          <div class="quote-update-fields__label">
            Diferencia · {{ row.name }}
          </div>
          <v-text-field
            :model-value="row.difference"
            :class="{ 'quote-update-fields__diff--changed': row.changed }"
            variant="outlined"
            density="compact"
            readonly
            hide-details
          />
        </v-col>
      </v-row>
      <v-row
        v-if="!readonly"
        dense
        class="mt-1"
      >
        <v-col
          cols="12"
          md="4"
          offset-md="4"
        >
          <v-autocomplete
            v-model="newContainer"
            :items="addableContainers"
            item-title="name"
            item-value="id"
            label="Agregar otro tipo de contenedor"
            prepend-inner-icon="mdi-plus"
            variant="outlined"
            density="compact"
            hide-details
            @update:model-value="addContainer"
          />
        </v-col>
      </v-row>
      <v-alert
        v-if="!readonly && !hasContainers"
        type="warning"
        variant="tonal"
        density="compact"
        class="mt-2"
        text="Ingresa al menos un contenedor con cantidad mayor que 0."
      />
    </template>

    <!-- Una fila por dato: las tres columnas quedan alineadas aunque aparezca un mensaje de validación. -->
    <v-row
      v-for="row in rows"
      :key="row.key"
      dense
      class="mt-1"
    >
      <v-col
        cols="12"
        md="4"
      >
        <div class="quote-update-fields__label">
          {{ COMPARISON_LABELS[row.key].quoted }}
        </div>
        <v-text-field
          :model-value="row.original"
          variant="solo-filled"
          flat
          density="compact"
          readonly
          hide-details
        />
      </v-col>
      <v-col
        cols="12"
        md="4"
      >
        <div class="quote-update-fields__label">
          {{ COMPARISON_LABELS[row.key].requested }} <span
            v-if="!readonly"
            class="text-error"
          >*</span>
        </div>
        <v-text-field
          v-if="!readonly"
          :model-value="form[row.key] ?? ''"
          type="number"
          min="0"
          variant="outlined"
          density="compact"
          hide-details="auto"
          :rules="[positive]"
          @update:model-value="(value: string) => setNumber(row.key, value)"
        />
        <v-text-field
          v-else
          :model-value="row.requested"
          variant="outlined"
          density="compact"
          readonly
          hide-details
        />
      </v-col>
      <v-col
        cols="12"
        md="4"
      >
        <div class="quote-update-fields__label">
          {{ COMPARISON_LABELS[row.key].difference }}
        </div>
        <v-text-field
          :model-value="row.difference"
          :class="{ 'quote-update-fields__diff--changed': row.changed }"
          variant="outlined"
          density="compact"
          readonly
          hide-details
        />
      </v-col>
    </v-row>

    <v-row
      dense
      class="mt-1"
    >
      <v-col
        cols="12"
        md="4"
      >
        <div class="quote-update-fields__label">
          Vigencia de la Cotización (Cliente)
        </div>
        <v-text-field
          :model-value="calendarDateLabel(original.valid_until)"
          variant="solo-filled"
          flat
          density="compact"
          readonly
          hide-details
        />
      </v-col>
      <v-col
        cols="12"
        md="4"
      >
        <div class="quote-update-fields__label">
          Vigencia para Operaciones <span
            v-if="!readonly"
            class="text-error"
          >*</span>
        </div>
        <v-text-field
          v-if="!readonly"
          v-model="form.date_end_operaciones"
          type="date"
          variant="outlined"
          density="compact"
          hide-details="auto"
          :rules="dateRules"
        />
        <v-text-field
          v-else
          :model-value="calendarDateLabel(form.date_end_operaciones)"
          variant="outlined"
          density="compact"
          readonly
          hide-details
        />
      </v-col>
    </v-row>

    <div class="mt-4">
      <div class="quote-update-fields__label">
        Comentario adicional
      </div>
      <v-textarea
        v-model="form.comentario"
        :readonly="readonly"
        :placeholder="readonly ? 'Sin comentario' : 'Describe el cambio (p. ej., ajuste de peso, volumen o valor de mercancía).'"
        variant="outlined"
        rows="3"
        auto-grow
        :counter="readonly ? undefined : COMMENT_MAX"
        :maxlength="COMMENT_MAX"
        :hide-details="readonly"
      />
    </div>
  </div>
</template>

<style scoped>
.quote-update-fields__head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 6px;
  font-weight: 700;
  font-size: 14px;
}

.quote-update-fields__head--original {
  background: #eef1f5;
}

.quote-update-fields__head--update {
  background: #e8f1fb;
}

.quote-update-fields__head--difference {
  background: #fdecec;
  color: #c62828;
}

.quote-update-fields__label {
  margin-bottom: 4px;
  font-size: 13px;
  color: #4a5263;
}

.quote-update-fields__diff--changed :deep(.v-field) {
  background: #fdecec;
  color: #c62828;
  font-weight: 700;
}
</style>
