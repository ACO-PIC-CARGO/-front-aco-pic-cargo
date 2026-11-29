<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { storeToRefs } from "pinia";
import { amountRule } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { CostCandidate, QuoteLine } from "@/types/aduanaQuote";
import { currencyFormat } from "@/utils/cotizacion";
import AduanaChargeSelect from "./AduanaChargeSelect.vue";
import AduanaProviderField from "./AduanaProviderField.vue";
import { chargeChoiceOf, isPercentCharge, withCharge } from "./aduanaQuoteCharge";
import { lineTotals, type OptionSection } from "./aduanaQuoteLines";
import { toNumber } from "./aduanaQuoteQuantity";

/** `stepByStep` shows the sections one at a time, each opened by "Ver siguientes costos". */
const props = defineProps<{ sections: OptionSection[]; total: number; stepByStep: boolean }>();
const emit = defineEmits<{
  create: [];
  edit: [line: QuoteLine];
  remove: [line: QuoteLine];
  addOptional: [candidate: CostCandidate];
  reviewed: [];
}>();

const store = useAduanaQuoteStore();
const { readonly } = storeToRefs(store);
const priceRules = [amountRule("Escribe un número de 0 o más.")];
const keyOf = (section: OptionSection | undefined) => String(section?.service.service_id);
const shownCount = shallowRef(1);
const opened = shallowRef<string[]>(props.stepByStep ? [keyOf(props.sections[0])] : []);
const shown = computed(() => (props.stepByStep ? props.sections.slice(0, shownCount.value) : props.sections));

function showNext() {
  if (shownCount.value < props.sections.length) {
    opened.value = [keyOf(props.sections[shownCount.value])];
    shownCount.value += 1;
  } else {
    opened.value = [];
    emit("reviewed");
  }
}

const totalsOf = (line: QuoteLine) => lineTotals(line, store.context);
const changeCharge = (line: QuoteLine, choice: string | null) => choice && Object.assign(line, withCharge(line, choice));
</script>

<template>
  <v-container fluid>
    <div class="text-headline-small my-1 py-2">
      Costos {{ currencyFormat(total) }}
      <v-btn
        v-if="!readonly"
        variant="text"
        icon
        color="primary"
        aria-label="Agregar un costo"
        @click="emit('create')"
      >
        <v-icon>mdi-plus</v-icon>
      </v-btn>
    </div>
    <p v-if="!sections.length">
      {{
        readonly
          ? "Esta opción no tiene costos."
          : "No hay servicios marcados. Márcalos en Datos de la Carga o agrega un costo con el botón +."
      }}
    </p>
    <v-expansion-panels
      v-model="opened"
      multiple
    >
      <v-expansion-panel
        v-for="section in shown"
        :key="keyOf(section)"
        :value="keyOf(section)"
        class="my-1"
      >
        <v-expansion-panel-title>{{ section.service.name }}: {{ currencyFormat(section.cost) }}</v-expansion-panel-title>
        <v-expansion-panel-text class="cost-panel">
          <p
            v-if="!section.lines.length"
            class="pa-3"
          >
            Este servicio aún no tiene costos en esta opción.
            <template v-if="!readonly">
              Agrégalos con el botón + de Costos.
            </template>
          </p>
          <v-table
            v-else
            density="compact"
          >
            <thead>
              <tr>
                <th v-if="!readonly" />
                <th>Proveedor</th>
                <th>Conceptos</th>
                <th>Multiplicador</th>
                <th class="text-end">
                  Cantidad
                </th>
                <th class="text-end">
                  Costo Unitario
                </th>
                <th class="text-end">
                  Sub Total
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="line in section.lines"
                :key="line.key"
              >
                <td
                  v-if="!readonly"
                  class="text-no-wrap"
                >
                  <v-btn
                    variant="text"
                    icon
                    color="red"
                    size="x-small"
                    density="comfortable"
                    class="mx-1"
                    aria-label="Quitar costo"
                    @click="emit('remove', line)"
                  >
                    <v-icon>mdi-delete</v-icon>
                  </v-btn>
                  <v-btn
                    variant="text"
                    icon
                    color="warning"
                    size="x-small"
                    density="comfortable"
                    class="mx-1"
                    aria-label="Editar costo: mínimo, unidad, naturaleza e impuestos"
                    @click="emit('edit', line)"
                  >
                    <v-icon>mdi-pencil</v-icon>
                  </v-btn>
                </td>
                <td class="cost-panel__provider">
                  <AduanaProviderField
                    v-model:provider-id="line.provider_id"
                    v-model:provider="line.provider"
                    aria-label="Proveedor"
                  />
                </td>
                <td class="cost-panel__concept">
                  <v-text-field
                    v-model="line.concept"
                    density="compact"
                    maxlength="150"
                    aria-label="Concepto"
                  />
                </td>
                <td class="cost-panel__charge">
                  <AduanaChargeSelect
                    :model-value="chargeChoiceOf(line)"
                    aria-label="Multiplicador"
                    @update:model-value="changeCharge(line, $event)"
                  />
                </td>
                <td class="cost-panel__amount text-end">
                  <v-text-field
                    v-if="line.basis === 'QUANTITY'"
                    v-model="line.quantity"
                    density="compact"
                    type="number"
                    min="0"
                    step="any"
                    aria-label="Cantidad"
                    :title="line.quantity_unit ?? ''"
                    :rules="priceRules"
                  />
                  <span v-else>{{ totalsOf(line).quantity }}</span>
                </td>
                <td class="cost-panel__amount">
                  <v-text-field
                    v-model="line.unit_cost"
                    density="compact"
                    type="number"
                    min="0"
                    step="any"
                    aria-label="Costo unitario"
                    :prefix="isPercentCharge(line) ? undefined : '$'"
                    :suffix="isPercentCharge(line) ? '%' : undefined"
                    :rules="priceRules"
                  />
                </td>
                <td class="cost-panel__amount text-end">
                  {{ currencyFormat(totalsOf(line).cost_total) }}
                  <div
                    v-if="line.use_minimum"
                    class="cost-panel__minimum text-medium-emphasis"
                  >
                    Mín. {{ currencyFormat(toNumber(line.minimum)) }}
                  </div>
                </td>
              </tr>
            </tbody>
          </v-table>
          <v-menu v-if="section.optional.length">
            <template #activator="{ props: menu }">
              <v-btn
                v-bind="menu"
                class="ma-1"
                size="small"
                variant="text"
                color="primary"
                prepend-icon="mdi-plus"
              >
                Agregar concepto del catálogo
              </v-btn>
            </template>
            <v-list density="compact">
              <v-list-item
                v-for="candidate in section.optional"
                :key="String(candidate.id)"
                :title="candidate.concept"
                @click="emit('addOptional', candidate)"
              />
            </v-list>
          </v-menu>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
    <div
      v-if="stepByStep && sections.length"
      class="text-end mt-2"
    >
      <v-btn
        color="success"
        @click="showNext"
      >
        Ver siguientes costos
      </v-btn>
    </div>
  </v-container>
</template>

<style scoped>
.cost-panel :deep(.v-expansion-panel-text__wrapper) {
  padding: 0;
}

td {
  padding: 0 3px !important;
}

th {
  padding: 0 6px !important;
}

.cost-panel__provider {
  width: 20%;
  min-width: 130px;
}

.cost-panel__concept {
  width: 30%;
  min-width: 120px;
}

.cost-panel__charge {
  width: 20%;
  min-width: 110px;
}

.cost-panel__amount {
  min-width: 80px;
}

.cost-panel__minimum {
  font-size: 0.7rem;
  white-space: nowrap;
}
</style>
