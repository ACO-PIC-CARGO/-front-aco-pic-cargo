<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from "vue";
import { storeToRefs } from "pinia";
import Swal from "sweetalert2";
import { amountRule } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { Id, QuoteService } from "@/types/aduanaQuote";
import AduanaPricingNoteField from "./AduanaPricingNoteField.vue";
import { required } from "./aduanaQuoteFieldRules";
import { money } from "./aduanaQuoteFormat";
import { cifOf, serviceLineCount } from "./aduanaQuoteLines";

const store = useAduanaQuoteStore();
const { readonly, cargo, header, setup, services, options, routeReady, loadingCosts } = storeToRefs(store);
const form = useTemplateRef("form");
const newServiceForm = useTemplateRef("newServiceForm");
/** The native checkbox keeps the click of a refused change; a new key draws it again. */
const refusals = shallowRef(0);
const adding = shallowRef(false);
const newServiceId = shallowRef<Id | null>(null);
const optionalAmount = [amountRule(null)];
const otherServices = computed(() =>
  setup.value.services.filter((service) => !services.value.some((item) => String(item.service_id) === String(service.id))),
);

async function setIncluded(service: QuoteService, included: boolean) {
  const count = included ? 0 : serviceLineCount(options.value, service.service_id);
  if (count > 0) {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      titleText: `¿Quitar «${service.name}»?`,
      text:
        count === 1
          ? "Se borra su costo, aunque lo hayas escrito o editado."
          : `Se borran sus ${count} costos en todas las opciones, incluidos los que escribiste o editaste.`,
      showCancelButton: true,
      confirmButtonText: "Quitar servicio",
      cancelButtonText: "Cancelar",
    });
    if (!isConfirmed) {
      refusals.value += 1;
      return;
    }
  }
  store.setServiceIncluded(service.service_id, included);
}

function openNewService() {
  newServiceId.value = null;
  adding.value = true;
}

async function addService() {
  if (!(await newServiceForm.value?.validate())?.valid || newServiceId.value === null) return;
  store.includeService(newServiceId.value);
  adding.value = false;
}

const validate = async () => (await form.value?.validate())?.valid ?? false;

defineExpose({ validate });
</script>

<template>
  <v-card elevation="0">
    <v-card-title>
      SERVICIOS A REALIZAR:
      <v-btn
        v-if="!readonly"
        variant="text"
        icon
        color="primary"
        aria-label="Agregar un servicio"
        @click="openNewService"
      >
        <v-icon>mdi-plus</v-icon>
      </v-btn>
    </v-card-title>
    <v-card-subtitle
      v-if="!readonly"
      class="text-wrap font-weight-bold"
    >
      Desmarca los servicios que NO deseas utilizar.
    </v-card-subtitle>
    <v-card-text>
      <v-row>
        <v-col
          cols="12"
          lg="9"
        >
          <h4 class="mb-2">
            ADUANAS
          </h4>
          <v-progress-linear
            v-if="loadingCosts"
            class="mb-2"
            indeterminate
            color="primary"
          />
          <p v-if="readonly && !services.length">
            Esta cotización no tiene servicios de aduana.
          </p>
          <p v-else-if="!routeReady">
            Elige el sentido y el tipo de embarque para ver los servicios de aduana de esta ruta.
          </p>
          <p v-else-if="!services.length && !loadingCosts">
            No hay costos predefinidos de aduana para esta ruta. Revisa el sentido y el embarque, agrega un
            servicio con el botón + o registra costos en Ficheros › Aduanas.
          </p>
          <v-row class="my-0">
            <v-col
              v-for="service in services"
              :key="String(service.service_id)"
              cols="12"
              sm="6"
              lg="4"
              class="py-0 mb-2"
            >
              <v-checkbox
                :key="refusals"
                :model-value="service.included"
                :label="service.name"
                density="compact"
                @update:model-value="setIncluded(service, Boolean($event))"
              />
            </v-col>
          </v-row>
        </v-col>
        <v-col
          cols="12"
          lg="3"
        >
          <h4 class="mb-2">
            OPCIONAL
          </h4>
          <v-form ref="form">
            <v-text-field
              v-model="cargo.fob"
              prefix="$"
              label="Valor de la mercancía (FOB)"
              type="number"
              step="any"
              min="0"
              autocomplete="off"
              density="compact"
              :rules="optionalAmount"
            />
            <v-text-field
              v-model="cargo.freight"
              prefix="$"
              label="Flete"
              type="number"
              step="any"
              min="0"
              autocomplete="off"
              density="compact"
              :rules="optionalAmount"
            />
            <v-text-field
              v-model="cargo.insurance"
              prefix="$"
              label="Seguro"
              type="number"
              step="any"
              min="0"
              autocomplete="off"
              density="compact"
              :rules="optionalAmount"
            />
            <v-text-field
              :model-value="money(cifOf(cargo))"
              prefix="$"
              label="Total CIF"
              density="compact"
              readonly
            />
            <v-text-field
              v-model="header.goods_description"
              label="Descripción de carga"
              autocomplete="off"
              density="compact"
              maxlength="500"
            />
          </v-form>
          <p
            v-if="!readonly"
            class="text-body-small text-medium-emphasis mt-2"
          >
            FOB, flete y seguro se piden al guardar solo si algún impuesto o concepto de porcentaje los usa.
          </p>
        </v-col>
      </v-row>
      <AduanaPricingNoteField class="mt-4" />
    </v-card-text>
    <v-divider />
    <v-dialog
      v-model="adding"
      max-width="460"
    >
      <v-form
        ref="newServiceForm"
        @submit.prevent="addService"
      >
        <v-card>
          <v-card-title>Nuevo Servicio</v-card-title>
          <v-card-text>
            <v-select
              v-model="newServiceId"
              :items="otherServices"
              item-title="name"
              item-value="id"
              label="Servicio"
              no-data-text="Todos los servicios de Ficheros › Aduanas ya están en la lista."
              :rules="required('Elige el servicio.')"
            />
          </v-card-text>
          <v-card-actions>
            <v-spacer />
            <v-btn
              type="submit"
              color="success"
            >
              Guardar
            </v-btn>
            <v-btn
              color="red"
              @click="adding = false"
            >
              Cancelar
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-form>
    </v-dialog>
  </v-card>
</template>
