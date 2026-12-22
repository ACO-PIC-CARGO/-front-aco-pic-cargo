<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from "vue";
import { useDisplay } from "vuetify";
import { nonNegativeAmount } from "@/components/Configuracion/Pricing/amountRule";
import { conceptFormFrom } from "@/components/Configuracion/Aduanas/aduanaSubtypeSections";
import { useDialogSave } from "@/composables/useDialogSave";
import { useAduanaCatalogStore } from "@/stores/aduanaCatalog";
import type {
  AduanaSubtypeConcept,
  AduanaSubtypeConceptForm,
  AduanaSubtypeMultiplier,
  AduanaSubtypeSection,
} from "@/types/aduanaCatalog";
import type { Id } from "@/types/aduanaQuote";
import { aduanaNotice } from "@/utils/aduanaNotice";
import { hasFailed, notifySuccess } from "@/utils/request";

const props = defineProps<{
  sections: AduanaSubtypeSection[];
  concept: AduanaSubtypeConcept | null;
  presetSectionId: Id | null;
}>();
const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>({ required: true });

const CONCEPT_MAX = 150;
const store = useAduanaCatalogStore();
const { xs } = useDisplay();

const blank = (): AduanaSubtypeConceptForm => ({
  id: null,
  section_id: props.presetSectionId,
  concept: "",
  cost: null,
  multiplier_code: null,
  use_minimum: false,
  minimum: null,
  active: true,
});
const multipliers = ref<AduanaSubtypeMultiplier[]>([]);
const draft = ref<AduanaSubtypeConceptForm>(blank());
const form = useTemplateRef("form");
const { saving, serverError, save } = useDialogSave(open, form, persist);
const isEditing = computed(() => Boolean(draft.value.id));
const sectionItems = computed(() =>
  props.sections.map((section) => ({ title: section.active ? section.name : `${section.name} (inactiva)`, value: section.id })),
);

const required = (message: string) => (value: unknown) =>
  (value !== null && value !== undefined && String(value).trim() !== "") || message;
const sectionRules = [required("Elige la sección.")];
const conceptRules = [required("Escribe el concepto.")];
const costRules = [required("Escribe el costo."), nonNegativeAmount];
const multiplierRules = [required("Elige el multiplicador.")];
const minimumRules = [required("Escribe el valor mínimo."), nonNegativeAmount];

watch(open, async (isOpen) => {
  if (!isOpen) return;
  draft.value = props.concept ? conceptFormFrom(props.concept) : blank();
  serverError.value = "";
  await nextTick();
  form.value?.resetValidation();
});

onMounted(async () => {
  const answer = await store.loadSubtypeMultipliers();
  multipliers.value = answer.estadoflag ? answer.data : [];
  if (hasFailed(answer)) aduanaNotice("failure", { title: "No pudimos cargar los multiplicadores", text: answer.mensaje });
});

async function persist() {
  const answer = await store.saveSubtypeConcept(draft.value);
  if (!answer.estadoflag) return answer.mensaje;
  notifySuccess(answer.mensaje);
  emit("saved");
  return null;
}
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="560"
    :fullscreen="xs"
  >
    <v-form
      ref="form"
      @submit.prevent="save"
    >
      <v-card>
        <v-card-title class="pt-5 px-6">
          {{ isEditing ? "Editar concepto" : "Nuevo concepto" }}
        </v-card-title>
        <v-card-text class="px-6">
          <v-select
            id="aduana-subtype-concept-section"
            v-model="draft.section_id"
            label="Sección"
            :items="sectionItems"
            :rules="sectionRules"
          />
          <v-text-field
            id="aduana-subtype-concept"
            v-model="draft.concept"
            class="mt-2"
            label="Concepto"
            :rules="conceptRules"
            :counter="CONCEPT_MAX"
            :maxlength="CONCEPT_MAX"
          />
          <v-select
            id="aduana-subtype-concept-multiplier"
            v-model="draft.multiplier_code"
            class="mt-2"
            :items="multipliers"
            item-title="name"
            item-value="code"
            label="Multiplicador"
            hint="Define cuántas veces se cobra el costo en la cotización."
            persistent-hint
            :rules="multiplierRules"
          />
          <v-text-field
            id="aduana-subtype-concept-cost"
            v-model="draft.cost"
            class="mt-2"
            label="Costo"
            type="number"
            min="0"
            step="0.01"
            prefix="US$"
            :rules="costRules"
          />
          <v-switch
            v-model="draft.use_minimum"
            label="Considerar valor mínimo"
            color="success"
            hide-details
          />
          <v-text-field
            v-if="draft.use_minimum"
            id="aduana-subtype-concept-minimum"
            v-model="draft.minimum"
            label="Valor mínimo"
            type="number"
            min="0"
            step="0.01"
            prefix="US$"
            hint="Si el cálculo da menos, la cotización cobra este valor."
            persistent-hint
            :rules="minimumRules"
          />
          <v-switch
            v-model="draft.active"
            label="Activo"
            color="success"
            hide-details
          />
          <v-alert
            v-if="serverError"
            type="warning"
            variant="tonal"
            class="mt-4"
            :text="serverError"
          />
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
            type="submit"
            color="success"
            variant="flat"
            :loading="saving"
          >
            {{ isEditing ? "Guardar cambios" : "Crear concepto" }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-form>
  </v-dialog>
</template>
