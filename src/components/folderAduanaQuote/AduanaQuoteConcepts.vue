<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from "vue";
import { storeToRefs } from "pinia";
import Swal from "sweetalert2";
import { amountRule } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import AduanaPricingNoteField from "./AduanaPricingNoteField.vue";
import { money } from "./aduanaQuoteFormat";
import { LOSES_WORK } from "@/utils/pricingSwal";
import { cifOf, sectionChecked, sectionsOf } from "./aduanaQuoteLines";

const store = useAduanaQuoteStore();
const { readonly, cargo, header, candidates, options, routeReady, loadingCosts } = storeToRefs(store);
const form = useTemplateRef("form");
/** The native checkbox keeps the click of a refused change; a new key draws it again. */
const refusals = shallowRef(0);
const optionalAmount = [amountRule(null)];

/** The subtype's sections while quoting, the quote's own ones when only viewing; their concepts load in Costos. */
const sections = computed(() =>
  sectionsOf(readonly.value ? [] : candidates.value, options.value).map(({ name }) => ({
    name,
    checked: store.isSectionIncluded(name),
  })),
);

async function setIncluded(section: string, included: boolean) {
  if (!included && sectionChecked(options.value, section)) {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      title: `¿Quitar la sección «${section}»?`,
      text: "Sus conceptos se quitan de Costos en todas las opciones, con los cambios que les hiciste. Si la vuelves a marcar, regresan con los valores del subtipo.",
      showCancelButton: true,
      confirmButtonText: "Sí, quitar",
      cancelButtonText: "No, cancelar",
      ...LOSES_WORK,
    });
    if (!isConfirmed) {
      refusals.value += 1;
      return;
    }
  }
  store.setSectionIncluded(section, included);
}

const validate = async () => (await form.value?.validate())?.valid ?? false;

defineExpose({ validate });
</script>

<template>
  <v-card elevation="0">
    <v-card-title>
      SECCIONES A COTIZAR:
    </v-card-title>
    <v-card-subtitle
      v-if="!readonly"
      class="text-wrap font-weight-bold"
    >
      Desmarca las secciones que NO deseas cotizar. Sus conceptos se cargan en Costos.
    </v-card-subtitle>
    <v-card-text>
      <v-row>
        <v-col
          cols="12"
          lg="9"
        >
          <v-progress-linear
            v-if="loadingCosts"
            class="mb-2"
            indeterminate
            color="primary"
          />
          <p v-if="readonly && !sections.length">
            Esta cotización no tiene secciones de aduana.
          </p>
          <p v-else-if="!readonly && header.aduana_subtype_id === null">
            Elige el subtipo de aduana en Datos principales para cargar sus secciones.
          </p>
          <p v-else-if="!readonly && !routeReady">
            Elige el sentido para cargar las secciones del subtipo.
          </p>
          <p v-else-if="!readonly && !sections.length && !loadingCosts">
            Este subtipo no tiene conceptos activos. Agrégalos en Ficheros › Aduanas › Subtipos.
          </p>
          <v-row class="my-0">
            <v-col
              v-for="section in sections"
              :key="section.name"
              cols="12"
              sm="6"
              lg="4"
              class="py-0 mb-2"
            >
              <v-checkbox
                :key="refusals"
                :model-value="section.checked"
                :label="section.name"
                :disabled="readonly"
                density="compact"
                @update:model-value="setIncluded(section.name, Boolean($event))"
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
  </v-card>
</template>
