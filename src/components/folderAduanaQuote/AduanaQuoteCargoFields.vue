<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef } from "vue";
import { storeToRefs } from "pinia";
import Swal from "sweetalert2";
import { useDebouncedSearch } from "@/composables/useDebouncedSearch";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { Amount, Id } from "@/types/aduanaQuote";
import { serverSearchText } from "@/utils/serverSearch";
import AduanaDangerousGoodsField from "./AduanaDangerousGoodsField.vue";
import AduanaQuoteContainerDialog from "./AduanaQuoteContainerDialog.vue";
import VolumeCalculatorDialog from "./VolumeCalculatorDialog.vue";
import { chargeableWeight, isAir, volumetricWeight, type CargoTotals } from "./aduanaQuoteCargo";
import { positive, required, wholeFrom } from "./aduanaQuoteFieldRules";
import { toNumber } from "./aduanaQuoteQuantity";
import { cargoProblem } from "./aduanaQuoteRules";

type PortKind = "origin" | "destination";

defineProps<{ done: boolean }>();
const emit = defineEmits<{ continue: [] }>();

const CONTAINER_HEADERS = [
  { title: "#", key: "number" },
  { title: "Tipo Contenedor", key: "container_id" },
  { title: "Cantidad", key: "quantity" },
];

const store = useAduanaQuoteStore();
const { readonly, cargo, header, setup, shipment, fcl, containerTypes, portsOrigin, portsDestination } = storeToRefs(store);
const routeForm = useTemplateRef("routeForm");
const piecesForm = useTemplateRef("piecesForm");
const draft = ref<Record<keyof CargoTotals, Amount>>({ packages: null, weight_kg: null, volume_m3: null });
const calculating = shallowRef(false);
const addingContainer = shallowRef(false);
const containerHeaders = computed(() => (readonly.value ? CONTAINER_HEADERS : [{ title: "", key: "action" }, ...CONTAINER_HEADERS]));
const air = computed(() => isAir(shipment.value));
const airWeights = computed(() => ({
  volumetric: volumetricWeight(toNumber(cargo.value.volume_m3)),
  chargeable: chargeableWeight(toNumber(cargo.value.weight_kg), toNumber(cargo.value.volume_m3)),
}));
const packagesRules = wholeFrom(1, "Escribe un número entero de 1 o más.");
const measureRules = positive("Escribe un número mayor que 0.");

const containerName = (id: Id | null) => containerTypes.value.find((item) => String(item.id) === String(id))?.name ?? "";

const searchOrigin = useDebouncedSearch((search: string) => store.loadPorts("origin", search));
const searchDestination = useDebouncedSearch((search: string) => store.loadPorts("destination", search));

function searchPorts(kind: PortKind, text: string | null) {
  const origin = kind === "origin";
  const search = serverSearchText(text, origin ? portsOrigin.value : portsDestination.value, (port) => port.name);
  if (search) (origin ? searchOrigin : searchDestination)(search);
}

async function addPieces() {
  if (!(await piecesForm.value?.validate())?.valid) return;
  setPieces({
    packages: toNumber(draft.value.packages),
    weight_kg: toNumber(draft.value.weight_kg),
    volume_m3: toNumber(draft.value.volume_m3),
  });
  piecesForm.value?.reset();
}

function setPieces(totals: CargoTotals) {
  Object.assign(cargo.value, totals);
}

function removeContainer(index: number) {
  cargo.value.containers = cargo.value.containers.filter((_, position) => position !== index);
}

const validate = async () => (await routeForm.value?.validate())?.valid ?? false;

async function next() {
  if (!(await validate())) return;
  const problem = cargoProblem(cargo.value, fcl.value);
  if (problem) {
    Swal.fire({ icon: "warning", title: fcl.value ? "Falta el contenedor" : "Faltan los datos de la carga", text: problem });
    return;
  }
  emit("continue");
}

defineExpose({ validate });
</script>

<template>
  <v-card elevation="0">
    <v-card-title>Datos de la Carga</v-card-title>
    <v-card-text>
      <v-form ref="routeForm">
        <v-row>
          <v-col
            cols="12"
            lg="6"
            class="py-1"
          >
            <v-autocomplete
              v-model="header.port_origin_id"
              label="Puerto Origen"
              variant="outlined"
              density="compact"
              class="my-1"
              :items="portsOrigin"
              item-title="name"
              item-value="id_port"
              no-data-text="Escribe para buscar el puerto."
              :rules="required('Elige el puerto de origen.')"
              @update:search="searchPorts('origin', $event)"
            />
          </v-col>
          <v-col
            cols="12"
            lg="6"
            class="py-1"
          >
            <v-autocomplete
              v-model="header.port_destination_id"
              label="Puerto Destino"
              variant="outlined"
              density="compact"
              class="my-1"
              :items="portsDestination"
              item-title="name"
              item-value="id_port"
              no-data-text="Escribe para buscar el puerto."
              :rules="required('Elige el puerto de destino.')"
              @update:search="searchPorts('destination', $event)"
            />
          </v-col>
          <v-col
            cols="12"
            lg="6"
            class="py-1"
          >
            <v-autocomplete
              v-model="header.regime_id"
              label="Régimen Aduanero"
              variant="outlined"
              density="compact"
              class="my-1"
              :items="setup.regimes"
              item-title="name"
              item-value="id"
              :rules="required('Elige el régimen.')"
            />
          </v-col>
          <v-col
            cols="12"
            lg="6"
            class="py-1"
          >
            <v-text-field
              v-model="cargo.tariff_lines"
              label="Líneas Arancelarias"
              variant="outlined"
              density="compact"
              class="my-1"
              type="number"
              min="1"
              :rules="packagesRules"
            />
          </v-col>
        </v-row>
        <v-row>
          <v-col cols="12">
            <AduanaDangerousGoodsField v-model="header.dangerous_goods" />
          </v-col>
        </v-row>
      </v-form>

      <v-row v-if="!readonly">
        <v-col class="text-center">
          <v-icon color="red">
            mdi-arrow-down-left-bold
          </v-icon>
          <b>LLENAR ESTOS CAMPOS</b>
          <v-icon color="red">
            mdi-arrow-down-right-bold
          </v-icon>
        </v-col>
      </v-row>
      <v-form
        v-if="!fcl"
        ref="piecesForm"
        @submit.prevent
      >
        <v-row v-if="!readonly">
          <v-col
            cols="12"
            lg="4"
          >
            <v-text-field
              v-model="draft.packages"
              label="Número Bultos"
              variant="outlined"
              density="compact"
              type="number"
              min="0"
              suffix="uni"
              :rules="packagesRules"
              validate-on="submit"
              @keyup.enter="addPieces"
            />
          </v-col>
          <v-col
            cols="12"
            lg="4"
          >
            <v-text-field
              v-model="draft.weight_kg"
              label="Peso"
              variant="outlined"
              density="compact"
              type="number"
              min="0"
              suffix="kg"
              :rules="measureRules"
              validate-on="submit"
              @keyup.enter="addPieces"
            />
          </v-col>
          <v-col
            cols="12"
            lg="4"
          >
            <v-text-field
              v-model="draft.volume_m3"
              label="Volumen"
              variant="outlined"
              density="compact"
              type="number"
              min="0"
              suffix="m3"
              :rules="measureRules"
              validate-on="submit"
              @keyup.enter="addPieces"
            />
          </v-col>
          <v-col
            cols="12"
            class="text-center"
          >
            <v-btn
              class="mx-1"
              size="small"
              color="info"
              @click="addPieces"
            >
              AGREGAR
            </v-btn>
            <v-btn
              class="mx-1"
              size="small"
              color="warning"
              @click="calculating = true"
            >
              USAR CALCULADORA
            </v-btn>
          </v-col>
        </v-row>
        <v-row>
          <v-col cols="12">
            <v-table
              density="compact"
              class="elevation-1 my-2"
            >
              <thead class="bg-teal-lighten-2 text-white">
                <tr>
                  <th>Cant. Bultos</th>
                  <th>Peso (kg)</th>
                  <th>Volumen (m³)</th>
                  <template v-if="air">
                    <th>Peso volumétrico (kg)</th>
                    <th>Peso cargable (kg)</th>
                  </template>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{{ cargo.packages }}</td>
                  <td>{{ cargo.weight_kg }}</td>
                  <td>{{ cargo.volume_m3 }}</td>
                  <template v-if="air">
                    <td>{{ airWeights.volumetric }} kg</td>
                    <td>{{ airWeights.chargeable }} kg</td>
                  </template>
                </tr>
              </tbody>
            </v-table>
          </v-col>
        </v-row>
      </v-form>
      <v-row v-else>
        <v-col
          v-if="!readonly"
          cols="12"
          class="text-end"
        >
          <v-btn
            color="success"
            @click="addingContainer = true"
          >
            Agregar Contenedor
          </v-btn>
        </v-col>
        <v-col cols="12">
          <v-data-table
            :headers="containerHeaders"
            :items="cargo.containers"
            class="elevation-1"
            disable-sort
            hide-default-footer
            :items-per-page="-1"
            :no-data-text="
              readonly
                ? 'Esta cotización no tiene contenedores.'
                : 'Aún no hay contenedores. Agrégalos con el botón Agregar Contenedor.'
            "
          >
            <template #[`item.action`]="{ index }">
              <v-btn
                variant="text"
                icon
                color="red"
                aria-label="Quitar contenedor"
                @click="removeContainer(index)"
              >
                <v-icon>mdi-delete</v-icon>
              </v-btn>
            </template>
            <template #[`item.number`]="{ index }">
              {{ index + 1 }}
            </template>
            <template #[`item.container_id`]="{ item }">
              {{ containerName(item.container_id) }}
            </template>
          </v-data-table>
        </v-col>
      </v-row>
    </v-card-text>
    <v-card-actions
      v-if="!done"
      class="mt-auto"
    >
      <v-spacer />
      <v-btn
        color="#3F51B5"
        size="large"
        @click="next"
      >
        Continuar Servicios
      </v-btn>
    </v-card-actions>
    <AduanaQuoteContainerDialog v-model="addingContainer" />
    <VolumeCalculatorDialog
      v-model="calculating"
      @apply="setPieces"
    />
  </v-card>
</template>
