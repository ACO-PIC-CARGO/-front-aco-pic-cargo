<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { storeToRefs } from "pinia";
import Swal from "sweetalert2";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { QuoteOption } from "@/types/aduanaQuote";
import { currencyFormat } from "@/utils/cotizacion";
import { optionProviders, optionSections, optionTotals } from "./aduanaQuoteLines";
import { filled } from "./aduanaQuoteQuantity";

const emit = defineEmits<{ back: []; sell: [] }>();

const store = useAduanaQuoteStore();
const { readonly, options, usedOptions, services, candidates, context } = storeToRefs(store);
const rows = computed(() =>
  options.value.map((option) => ({
    option,
    providers: optionProviders(option),
    sections: optionSections(option, services.value, candidates.value, context.value),
    cost: optionTotals(option, context.value).cost,
  })),
);

/** The native checkbox keeps the click of a refused change; a new key draws it again. */
const refusals = shallowRef(0);

function setUsed(option: QuoteOption, used: boolean) {
  if (!used && option.selected && usedOptions.value.length === 1) {
    refusals.value += 1;
    Swal.fire({ icon: "warning", text: "Deja al menos una opción marcada con Usar." });
    return;
  }
  option.selected = used;
}

async function removeOption(option: QuoteOption) {
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    titleText: `¿Quitar la opción ${option.number}?`,
    text: "Se pierden sus costos e impuestos.",
    showCancelButton: true,
    confirmButtonText: "Quitar opción",
    cancelButtonText: "Cancelar",
  });
  if (!isConfirmed) return;
  store.removeOption(option.number);
  if (options.value.length === 1) emit("back");
}

async function sell() {
  const { isConfirmed } = await Swal.fire({
    icon: "question",
    width: 1000,
    html: "<h1>¿Quieres pasar a la venta del cliente final con las opciones marcadas en «Usar»?</h1>",
    confirmButtonColor: "green",
    showCancelButton: true,
    cancelButtonColor: "#4A85D2",
    confirmButtonText: "<h1>Sí, ir a la venta del cliente final</h1>",
    cancelButtonText: "<h1>Quedarme en la comparativa</h1>",
    showCloseButton: true,
    allowEnterKey: false,
    allowEscapeKey: false,
    allowOutsideClick: false,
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
            :key="String(section.service.service_id)"
            class="text-center"
          >
            {{ section.service.name }}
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
            :key="String(section.service.service_id)"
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
