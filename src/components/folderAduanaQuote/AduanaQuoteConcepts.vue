<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from "vue";
import { storeToRefs } from "pinia";
import Swal from "sweetalert2";
import { amountRule } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { ConceptCandidate } from "@/types/aduanaQuote";
import AduanaPricingNoteField from "./AduanaPricingNoteField.vue";
import { money } from "./aduanaQuoteFormat";
import { cifOf, conceptChecked, conceptEdited } from "./aduanaQuoteLines";

interface ConceptRow {
  key: string;
  name: string;
  checked: boolean;
  candidate: ConceptCandidate | null;
}

const store = useAduanaQuoteStore();
const { readonly, cargo, header, candidates, options, routeReady, loadingCosts } = storeToRefs(store);
const form = useTemplateRef("form");
/** The native checkbox keeps the click of a refused change; a new key draws it again. */
const refusals = shallowRef(0);
const optionalAmount = [amountRule(null)];

/** Each section with its concepts: the subtype's catalog while quoting, the quote's own lines when only viewing. */
const groups = computed(() => {
  const found = new Map<string, ConceptRow[]>();
  const add = (section: string, row: ConceptRow) => found.set(section, [...(found.get(section) ?? []), row]);
  if (readonly.value) {
    const seen = new Set<string>();
    for (const line of options.value.flatMap((option) => option.lines)) {
      const key = `${line.section_name}|${line.concept}`;
      if (seen.has(key)) continue;
      seen.add(key);
      add(line.section_name, { key, name: line.concept, checked: true, candidate: null });
    }
  } else {
    for (const candidate of candidates.value) {
      add(candidate.section, {
        key: String(candidate.id),
        name: candidate.concept,
        checked: conceptChecked(options.value, candidate.id),
        candidate,
      });
    }
  }
  return [...found.entries()].map(([section, concepts]) => ({ section, concepts }));
});

async function setIncluded(candidate: ConceptCandidate, included: boolean) {
  if (!included && conceptEdited(options.value, candidate)) {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      titleText: `¿Quitar «${candidate.concept}»?`,
      text: "Se borra de todas las opciones, con los cambios que le hiciste. Si lo vuelves a marcar, regresa con los valores del subtipo.",
      showCancelButton: true,
      confirmButtonText: "Quitar concepto",
      cancelButtonText: "Cancelar",
    });
    if (!isConfirmed) {
      refusals.value += 1;
      return;
    }
  }
  store.setConceptIncluded(candidate, included);
}

const validate = async () => (await form.value?.validate())?.valid ?? false;

defineExpose({ validate });
</script>

<template>
  <v-card elevation="0">
    <v-card-title>
      CONCEPTOS A COTIZAR:
    </v-card-title>
    <v-card-subtitle
      v-if="!readonly"
      class="text-wrap font-weight-bold"
    >
      Desmarca los conceptos que NO deseas cotizar.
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
          <p v-if="readonly && !groups.length">
            Esta cotización no tiene conceptos de aduana.
          </p>
          <p v-else-if="!readonly && header.aduana_subtype_id === null">
            Elige el subtipo de aduana en Datos principales para cargar sus conceptos.
          </p>
          <p v-else-if="!readonly && !routeReady">
            Elige el sentido para cargar los conceptos del subtipo.
          </p>
          <p v-else-if="!readonly && !groups.length && !loadingCosts">
            Este subtipo no tiene conceptos activos. Agrégalos en Ficheros › Aduanas › Subtipos.
          </p>
          <template
            v-for="group in groups"
            :key="group.section"
          >
            <h4 class="mb-2">
              {{ group.section.toUpperCase() }}
            </h4>
            <v-row class="my-0">
              <v-col
                v-for="concept in group.concepts"
                :key="concept.key"
                cols="12"
                sm="6"
                lg="4"
                class="py-0 mb-2"
              >
                <v-checkbox
                  :key="refusals"
                  :model-value="concept.checked"
                  :label="concept.name"
                  :disabled="readonly"
                  density="compact"
                  @update:model-value="concept.candidate && setIncluded(concept.candidate, Boolean($event))"
                />
              </v-col>
            </v-row>
          </template>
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
