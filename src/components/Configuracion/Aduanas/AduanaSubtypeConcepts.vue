<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef } from "vue";
import { storeToRefs } from "pinia";
import { useDisplay } from "vuetify";
import Swal from "sweetalert2";
import { nonNegativeAmount } from "@/components/Configuracion/Pricing/amountRule";
import { useDialogSave } from "@/composables/useDialogSave";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaCatalogStore } from "@/stores/aduanaCatalog";
import type { AduanaSubtype, AduanaSubtypeConcept, AduanaSubtypeConceptForm } from "@/types/aduanaCatalog";
import { hasFailed, notifySuccess } from "@/utils/request";

const props = defineProps<{ subtype: AduanaSubtype }>();
const emit = defineEmits<{ changed: [] }>();

const SCREEN = "aduanaSubtypes";
const CONCEPT_MAX = 150;
const MONEY = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const headers = [
  { title: "Concepto", key: "concept" },
  { title: "Costo", key: "cost", align: "end" },
  { title: "Estado", key: "active", sortable: false },
  { title: "Acciones", key: "actions", sortable: false, align: "end" },
] as const;

const store = useAduanaCatalogStore();
const { subtypeConcepts } = storeToRefs(store);
const { smAndDown, xs } = useDisplay();
const { can } = usePermissions();
const canCreate = can(SCREEN, "NUEVO");
const canEdit = can(SCREEN, "MODIFICAR");
const canDelete = can(SCREEN, "ELIMINAR");

const emptyForm = (): AduanaSubtypeConceptForm => ({ id: null, subtype_id: props.subtype.id, concept: "", cost: null, active: true });
const formFrom = (concept: AduanaSubtypeConcept): AduanaSubtypeConceptForm => ({
  id: concept.id,
  subtype_id: concept.subtype_id,
  concept: concept.concept,
  cost: concept.cost,
  active: concept.active,
});

const loading = shallowRef(false);
const dialog = shallowRef(false);
const draft = ref<AduanaSubtypeConceptForm>(emptyForm());
const form = useTemplateRef("form");
const { saving, serverError, save } = useDialogSave(dialog, form, persist);
const isEditing = computed(() => Boolean(draft.value.id));
const emptyText = computed(() =>
  canCreate
    ? `«${props.subtype.name}» aún no tiene conceptos. Pulsa Agregar concepto para crear el primero.`
    : `«${props.subtype.name}» aún no tiene conceptos.`,
);

const required = (message: string) => (value: unknown) => (value !== null && value !== undefined && String(value).trim() !== "") || message;
const conceptRules = [required("Escribe el concepto.")];
const costRules = [required("Escribe el costo."), nonNegativeAmount];

async function load() {
  loading.value = true;
  const answer = await store.loadSubtypeConcepts(props.subtype.id);
  loading.value = false;
  if (hasFailed(answer)) Swal.fire({ icon: "error", text: answer.mensaje });
}

async function openDialog(concept: AduanaSubtypeConcept | null) {
  draft.value = concept ? formFrom(concept) : emptyForm();
  serverError.value = "";
  dialog.value = true;
  await nextTick();
  form.value?.resetValidation();
}

async function persist() {
  const answer = await store.saveSubtypeConcept(draft.value);
  if (!answer.estadoflag) return answer.mensaje;
  notifySuccess(answer.mensaje);
  await load();
  emit("changed");
  return null;
}

async function toggleActive(concept: AduanaSubtypeConcept) {
  const answer = await store.saveSubtypeConcept({ ...formFrom(concept), active: !concept.active });
  if (answer.estadoflag) notifySuccess(`${concept.active ? "Desactivamos" : "Activamos"} el concepto ${concept.concept}.`);
  else Swal.fire({ icon: "warning", text: answer.mensaje });
  await load();
}

async function remove(concept: AduanaSubtypeConcept) {
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    titleText: `¿Eliminar el concepto «${concept.concept}»?`,
    text: "Si solo quieres dejar de usarlo por un tiempo, desactívalo.",
    showCancelButton: true,
    confirmButtonText: "Eliminar",
    cancelButtonText: "Cancelar",
  });
  if (!isConfirmed) return;
  const answer = await store.removeSubtypeConcept(concept.id);
  if (answer.estadoflag) notifySuccess(answer.mensaje);
  else Swal.fire({ icon: "warning", text: answer.mensaje });
  await load();
  emit("changed");
}

onMounted(load);
</script>

<template>
  <v-card variant="outlined">
    <div class="d-flex flex-wrap align-center ga-3 px-4 py-4">
      <h2 class="text-title-medium font-weight-bold">
        {{ subtype.name }}
      </h2>
      <v-chip
        v-if="!subtype.active"
        color="grey"
        size="small"
        variant="tonal"
      >
        Inactivo
      </v-chip>
      <v-spacer />
      <v-btn
        v-if="canCreate"
        color="success"
        prepend-icon="mdi-plus"
        :block="xs"
        @click="openDialog(null)"
      >
        Agregar concepto
      </v-btn>
    </div>
    <v-divider />

    <v-data-table
      :headers="headers"
      :items="subtypeConcepts"
      item-value="id"
      :loading="loading"
      :mobile="smAndDown"
      density="comfortable"
      :items-per-page="-1"
      hide-default-footer
      loading-text="Cargando conceptos…"
      :no-data-text="emptyText"
    >
      <template #[`item.concept`]="{ item }">
        <span class="font-weight-medium">{{ item.concept }}</span>
      </template>
      <template #[`item.cost`]="{ item }">
        <span class="text-no-wrap">{{ MONEY.format(Number(item.cost)) }}</span>
      </template>
      <template #[`item.active`]="{ item }">
        <v-chip
          :color="item.active ? 'success' : 'grey'"
          size="small"
          variant="tonal"
        >
          {{ item.active ? "Activo" : "Inactivo" }}
        </v-chip>
      </template>
      <template #[`item.actions`]="{ item }">
        <div class="d-flex justify-end">
          <v-btn
            v-if="canEdit"
            icon="mdi-pencil"
            variant="text"
            size="small"
            color="warning"
            :aria-label="`Editar ${item.concept}`"
            @click="openDialog(item)"
          />
          <v-btn
            v-if="canEdit"
            :icon="item.active ? 'mdi-toggle-switch' : 'mdi-toggle-switch-off-outline'"
            variant="text"
            size="small"
            :color="item.active ? 'success' : 'grey'"
            :aria-label="`${item.active ? 'Desactivar' : 'Activar'} ${item.concept}`"
            @click="toggleActive(item)"
          />
          <v-btn
            v-if="canDelete"
            icon="mdi-delete"
            variant="text"
            size="small"
            color="error"
            :aria-label="`Eliminar ${item.concept}`"
            @click="remove(item)"
          />
        </div>
      </template>
    </v-data-table>

    <v-dialog
      v-model="dialog"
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
          <v-card-subtitle class="px-6">
            {{ subtype.name }}
          </v-card-subtitle>
          <v-card-text class="px-6">
            <v-text-field
              id="aduana-subtype-concept"
              v-model="draft.concept"
              label="Concepto"
              :rules="conceptRules"
              :counter="CONCEPT_MAX"
              :maxlength="CONCEPT_MAX"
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
              @click="dialog = false"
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
  </v-card>
</template>
