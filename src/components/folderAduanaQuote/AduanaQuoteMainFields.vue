<script setup lang="ts">
import { computed, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import { storeToRefs } from "pinia";
import ClientPickerDialog from "@/components/comun/ClientPickerDialog.vue";
import { explainClientLocked } from "@/components/quoteConsolidation/explainClientLocked";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { useShipmentSubtypeStore } from "@/stores/shipmentSubtype";
import type { EstadoCotizacion } from "@/types/cotizacion";
import type { ClienteListado } from "@/types/entidades";
import { withChosenOption } from "@/utils/selectOptions";
import { required } from "./aduanaQuoteFieldRules";
import { incotermTitle } from "./aduanaQuoteFormat";

const { unified } = defineProps<{ done: boolean; unified: boolean }>();
const emit = defineEmits<{ continue: [] }>();

const store = useAduanaQuoteStore();
const subtypeStore = useShipmentSubtypeStore();
const { saved, readonly, editing, header, setup, marketing, statuses, people, priorities, modalities, shipments, incoterms } = storeToRefs(store);
const form = useTemplateRef("form");
const pickingClient = shallowRef(false);
const canCreateClient = usePermissions().can("aduanaQuoteNew", "NUEVO");
const subtypes = computed(() =>
  withChosenOption(
    subtypeStore.ofShipment(header.value.shipment_id),
    saved.value?.shipment_subtype_id,
    saved.value?.shipment_subtype,
  ),
);
const showsSupplier = computed(() =>
  incoterms.value.some((item) => String(item.id) === String(header.value.incoterm_id) && item.name === "EXW"),
);

const validate = async () => (await form.value?.validate())?.valid ?? false;

async function next() {
  if (await validate()) emit("continue");
}

function pickClient() {
  if (readonly.value) return;
  if (unified) explainClientLocked("aduana");
  else pickingClient.value = true;
}

function chooseClient(client: ClienteListado) {
  header.value.client_id = client.id;
  header.value.client_name = client.nombrecompleto ?? "";
  header.value.client_phone = client.phone ?? "";
}

watch(
  () => header.value.shipment_id,
  (shipmentId) => {
    header.value.shipment_subtype_id = subtypeStore.individualOf(shipmentId)?.id ?? null;
    header.value.port_origin_id = null;
    header.value.port_destination_id = null;
    store.loadPorts("origin", null);
    store.loadPorts("destination", null);
  },
);

onMounted(() => subtypeStore.load());

defineExpose({ validate });
</script>

<template>
  <v-card elevation="0">
    <v-card-title>Datos Principales</v-card-title>
    <v-card-text>
      <v-form ref="form">
        <v-container>
          <v-row>
            <v-col
              cols="12"
              class="my-0 py-0"
            >
              <v-select
                v-model="header.priority_id"
                label="Prioridad"
                variant="outlined"
                density="compact"
                class="my-1"
                :items="priorities"
                item-title="name"
                item-value="id"
                :clearable="!readonly"
              >
                <template #item="{ item, props: option }">
                  <v-list-item v-bind="option">
                    <template #title>
                      <v-chip
                        size="small"
                        :color="item.color_all"
                      >
                        {{ item.name }}
                      </v-chip>
                    </template>
                  </v-list-item>
                </template>
                <template #selection="{ item }">
                  <v-chip
                    size="small"
                    :color="item.color_all"
                  >
                    {{ item.name }}
                  </v-chip>
                </template>
              </v-select>
              <v-autocomplete
                v-model="header.marketing_id"
                label="Tipo de Marketing"
                variant="outlined"
                density="compact"
                class="my-1"
                :rules="required('Elige el tipo de marketing.')"
                :items="marketing"
                item-title="name"
                item-value="id"
              />
              <v-autocomplete
                v-model="header.status_id"
                label="Estado de la cotización"
                variant="outlined"
                density="compact"
                :rules="required('Elige el estado de la cotización.')"
                :items="statuses"
                item-title="name"
                item-value="id"
                :item-props="(item: EstadoCotizacion) => ({ disabled: Number(item.status) !== 1 })"
              />
            </v-col>
            <v-col
              cols="12"
              class="my-0 py-0"
            >
              <v-autocomplete
                v-model="header.seller_id"
                label="Ejecutivo"
                variant="outlined"
                density="compact"
                :rules="required('Elige el ejecutivo.')"
                :items="people"
                item-title="nombrecompleto"
                item-value="id"
              />
            </v-col>
            <v-col
              cols="12"
              class="my-0 py-0"
            >
              <v-autocomplete
                v-model="header.pricing_user_id"
                label="Pricing (opcional)"
                variant="outlined"
                density="compact"
                :items="people"
                item-title="nombrecompleto"
                item-value="id"
                :clearable="!readonly"
              />
            </v-col>
            <v-col
              cols="12"
              class="my-0 py-0"
            >
              <v-text-field
                :model-value="header.client_name"
                label="Nombre del cliente"
                placeholder="Busca y elige el cliente"
                :append-inner-icon="readonly ? undefined : 'mdi-account-search'"
                variant="outlined"
                density="compact"
                :rules="required('Elige el cliente.')"
                autocomplete="off"
                readonly
                @click="pickClient"
                @click:append-inner.stop="pickClient"
              />
            </v-col>
            <v-col
              cols="12"
              class="my-0 py-0"
            >
              <v-text-field
                :model-value="header.client_phone"
                label="Teléfono"
                variant="outlined"
                density="compact"
                readonly
              />
            </v-col>
            <v-col
              cols="12"
              class="my-0 py-0"
            >
              <v-autocomplete
                v-model="header.modality_id"
                label="Sentido"
                variant="outlined"
                density="compact"
                :disabled="editing"
                :rules="required('Elige el sentido.')"
                :items="modalities"
                item-title="name"
                item-value="id"
              />
            </v-col>
            <v-col
              cols="12"
              class="my-0 py-0"
            >
              <v-autocomplete
                v-model="header.shipment_id"
                label="Tipo de Embarque"
                variant="outlined"
                density="compact"
                :disabled="editing"
                :rules="required('Elige el tipo de embarque.')"
                :items="shipments"
                item-title="embarque"
                item-value="id"
              />
            </v-col>
            <v-col
              cols="12"
              class="my-0 py-0"
              v-if="subtypes.length"
            >
              <v-autocomplete
                v-model="header.shipment_subtype_id"
                label="Sub Tipo de Embarque"
                variant="outlined"
                density="compact"
                :rules="required('Elige el sub tipo de embarque.')"
                :items="subtypes"
                item-title="name"
                item-value="id"
              />
            </v-col>
            <v-col
              cols="12"
              class="my-0 py-0"
            >
              <v-autocomplete
                v-model="header.aduana_subtype_id"
                label="Subtipo de aduana"
                variant="outlined"
                density="compact"
                :rules="required('Elige el subtipo de aduana.')"
                :items="setup.subtypes"
                item-title="name"
                item-value="id"
                no-data-text="No hay subtipos activos. Créalos en Ficheros › Aduanas › Subtipos."
              />
            </v-col>
            <v-col
              cols="12"
              class="my-0 py-0"
            >
              <v-autocomplete
                v-model="header.incoterm_id"
                label="Incoterms"
                variant="outlined"
                density="compact"
                :rules="required('Elige el incoterm.')"
                :items="incoterms"
                :item-title="incotermTitle"
                item-value="id"
              />
            </v-col>
            <template v-if="showsSupplier">
              <v-col
                cols="12"
                class="my-0 py-0"
              >
                <v-text-field
                  v-model="header.supplier_name"
                  label="Nombre del proveedor"
                  variant="outlined"
                  density="compact"
                  maxlength="150"
                />
              </v-col>
              <v-col
                cols="12"
                class="my-0 py-0"
              >
                <v-text-field
                  v-model="header.supplier_phone"
                  label="Teléfono del proveedor"
                  variant="outlined"
                  density="compact"
                  maxlength="50"
                />
              </v-col>
              <v-col
                cols="12"
                class="my-0 py-0"
              >
                <v-text-field
                  v-model="header.supplier_address"
                  label="Dirección del proveedor"
                  variant="outlined"
                  density="compact"
                  maxlength="250"
                />
              </v-col>
            </template>
            <v-col
              v-if="!done"
              cols="12"
              class="my-0 py-0 text-end"
            >
              <v-btn
                color="#3F51B5"
                size="large"
                @click="next"
              >
                Continuar Datos Carga
              </v-btn>
            </v-col>
          </v-row>
        </v-container>
      </v-form>
    </v-card-text>
    <ClientPickerDialog
      v-model="pickingClient"
      :can-create="canCreateClient"
      @select="chooseClient"
    />
  </v-card>
</template>
