<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { storeToRefs } from "pinia";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { QuoteOption } from "@/types/aduanaQuote";
import { aduanaNotice, pill } from "@/utils/aduanaNotice";
import { currencyFormat } from "@/utils/cotizacion";
import { optionProviders, optionTotals, sectionTotals } from "./aduanaQuoteLines";
import { filled } from "./aduanaQuoteQuantity";

const emit = defineEmits<{ back: []; sell: [] }>();

const store = useAduanaQuoteStore();
const { readonly, options, usedOptions, sections: quoteSections, context } = storeToRefs(store);
const rows = computed(() =>
  options.value.map((option) => ({
    option,
    providers: optionProviders(option),
    sections: sectionTotals(option, quoteSections.value, context.value),
    cost: optionTotals(option, context.value).cost,
  })),
);

/** The native checkbox keeps the click of a refused change; a new key draws it again. */
const refusals = shallowRef(0);

function setUsed(option: QuoteOption, used: boolean) {
  if (!used && option.selected && usedOptions.value.length === 1) {
    refusals.value += 1;
    aduanaNotice("notice", { title: "La cotización necesita una opción", text: ["Deja al menos una opción marcada con ", pill("Usar.")] });
    return;
  }
  option.selected = used;
}

async function removeOption(option: QuoteOption) {
  const { isConfirmed } = await aduanaNotice("loss", {
    title: `¿Quitar la opción ${option.number}?`,
    text: "Se pierden sus costos e impuestos.",
    confirm: "Sí, quitar opción",
    cancel: "Cancelar",
  });
  if (!isConfirmed) return;
  store.removeOption(option.number);
  if (options.value.length === 1) emit("back");
}

async function sell() {
  const { isConfirmed } = await aduanaNotice("question", {
    title: "¿Pasar a la venta del cliente final?",
    text: ["Se usarán las opciones marcadas con ", pill("Usar.")],
    confirm: "Sí, ir a la venta",
    cancel: "Seguir comparando",
    allowEnterKey: false,
    allowEscapeKey: false,
  });
  if (isConfirmed) emit("sell");
}
</script>

<template>
  <v-container fluid>
    <h1>Comparativa de Costos</h1>
    <p v-if="!rows.length">
      Esta cotización aún no tiene costos.
    </p>
    <v-table
      v-else
      density="compact"
      class="elevation-1 my-7"
    >
      <thead>
        <tr>
          <th />
          <th class="text-center">
            Tarifa de Costos
          </th>
          <th class="text-center">
            Proveedor
          </th>
          <th
            v-for="section in rows[0]?.sections"
            :key="section.section.name"
            class="text-center"
          >
            {{ section.section.name }}
          </th>
          <th class="text-center">
            TOTAL
          </th>
          <th class="text-center">
            TIEMPO EN TRÁNSITO
          </th>
          <th class="text-center">
            Usar
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="{ option, providers, sections, cost } in rows"
          :key="option.number"
        >
          <td>
            <v-btn
              v-if="rows.length > 1 && !readonly"
              variant="text"
              icon
              color="red"
              size="x-small"
              :aria-label="`Quitar la opción ${option.number}`"
              @click="removeOption(option)"
            >
              <v-icon>mdi-delete</v-icon>
            </v-btn>
          </td>
          <td>Opción - {{ option.number }}</td>
          <td>{{ providers || "—" }}</td>
          <td
            v-for="section in sections"
            :key="section.section.name"
            class="text-center"
          >
            {{ currencyFormat(section.cost) }}
          </td>
          <td class="comparison__total text-center">
            {{ currencyFormat(cost) }}
          </td>
          <td class="text-center">
            {{ filled(option.transit_days) ? `${option.transit_days} días` : "—" }}
          </td>
          <td>
            <v-checkbox-btn
              :key="refusals"
              class="justify-center"
              :model-value="option.selected"
              :aria-label="`Usar la opción ${option.number}`"
              @update:model-value="setUsed(option, Boolean($event))"
            />
          </td>
        </tr>
      </tbody>
    </v-table>
    <div
      v-if="!readonly"
      class="d-flex flex-wrap justify-space-between ga-2"
    >
      <v-btn @click="emit('back')">
        Anterior
      </v-btn>
      <v-btn
        color="#3363A2"
        @click="sell"
      >
        Cotizar Venta final del cliente
      </v-btn>
    </div>
  </v-container>
</template>

<style scoped>
.comparison__total {
  background: #bbdefb;
  color: #0d47a1;
}
</style>
