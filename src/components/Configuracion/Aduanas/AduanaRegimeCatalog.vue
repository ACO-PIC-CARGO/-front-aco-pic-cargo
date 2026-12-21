<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef } from "vue";
import { storeToRefs } from "pinia";
import { useDisplay } from "vuetify";
import { useDialogSave } from "@/composables/useDialogSave";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaCatalogStore } from "@/stores/aduanaCatalog";
import type { AduanaRegime, AduanaRegimeForm } from "@/types/aduanaCatalog";
import { aduanaNotice } from "@/utils/aduanaNotice";
import { hasFailed, notifySuccess } from "@/utils/request";

const SCREEN = "aduanaRegimes";
const NAME_MAX = 100;
const headers = [
  { title: "Régimen", key: "name" },
  { title: "Predeterminado", key: "is_default", width: "18%" },
  { title: "Estado", key: "active", width: "15%" },
  { title: "Acciones", key: "actions", sortable: false, align: "end" },
] as const;

const store = useAduanaCatalogStore();
const { regimes } = storeToRefs(store);
const { smAndDown, xs } = useDisplay();
const { can } = usePermissions();
const canCreate = can(SCREEN, "NUEVO");
const canEdit = can(SCREEN, "MODIFICAR");
const canDelete = can(SCREEN, "ELIMINAR");

const loading = shallowRef(false);
const dialog = shallowRef(false);
const draft = ref<AduanaRegimeForm>({ id: null, name: "", is_default: false, active: true });
const form = useTemplateRef("form");
const { saving, serverError, save } = useDialogSave(dialog, form, persist);
const isEditing = computed(() => Boolean(draft.value.id));
const nameRules = [(value: string) => value.trim().length > 0 || "Escribe el nombre del régimen."];
const activeRules = [
  (value: boolean) =>
    value || !draft.value.is_default || "El régimen predeterminado debe estar activo. Actívalo o elige otro como predeterminado.",
];

async function load() {
  loading.value = true;
  const answer = await store.loadRegimes();
  loading.value = false;
  if (hasFailed(answer)) aduanaNotice("failure", { title: "No pudimos cargar los regímenes", text: answer.mensaje });
}

async function persist() {
  const answer = await store.saveRegime(draft.value);
  if (!answer.estadoflag) return answer.mensaje;
  notifySuccess(answer.mensaje);
  await load();
  return null;
}

async function openDialog(regime: AduanaRegime | null) {
  draft.value = regime
    ? { id: regime.id, name: regime.name, is_default: regime.is_default, active: regime.active }
    : { id: null, name: "", is_default: false, active: true };
  serverError.value = "";
  dialog.value = true;
  await nextTick();
  form.value?.resetValidation();
}

async function remove(regime: AduanaRegime) {
  const { isConfirmed } = await aduanaNotice("loss", {
    title: `¿Eliminar el régimen «${regime.name}»?`,
    text: "Ya no podrás elegirlo en los costos predefinidos.",
    confirm: "Sí, eliminar",
    cancel: "Cancelar",
  });
  if (!isConfirmed) return;
  const answer = await store.removeRegime(regime.id);
  if (answer.estadoflag) notifySuccess(answer.mensaje);
  else aduanaNotice("failure", { title: "No se eliminó el régimen", text: answer.mensaje });
  await load();
}

onMounted(load);
</script>

<template>
  <v-card class="px-3 px-sm-5 py-4">
    <div class="d-flex flex-wrap align-center ga-3 mb-4">
      <v-spacer class="d-none d-sm-flex" />
      <v-btn
        v-if="canCreate"
        color="success"
        prepend-icon="mdi-plus"
        :block="xs"
        @click="openDialog(null)"
      >
        Nuevo régimen
      </v-btn>
    </div>

    <v-data-table
      :headers="headers"
      :items="regimes"
      item-value="id"
      :loading="loading"
      :mobile="smAndDown"
      loading-text="Cargando regímenes aduaneros…"
      no-data-text="Aún no hay regímenes aduaneros."
      class="elevation-1"
    >
      <template #[`item.is_default`]="{ item }">
        <template v-if="item.is_default">
          <v-icon
            icon="mdi-check-circle"
            color="success"
          />
          <span class="d-sr-only">Predeterminado</span>
        </template>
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
            :aria-label="`Editar ${item.name}`"
            @click="openDialog(item)"
          />
          <v-btn
            v-if="canDelete && !item.in_use && !item.is_default"
            icon="mdi-delete"
            variant="text"
            size="small"
            color="error"
            :aria-label="`Eliminar ${item.name}`"
            @click="remove(item)"
          />
        </div>
      </template>
    </v-data-table>

    <v-dialog
      v-model="dialog"
      max-width="500"
      :fullscreen="xs"
    >
      <v-form
        ref="form"
        @submit.prevent="save"
      >
        <v-card>
          <v-card-title class="pt-5 px-6">
            {{ isEditing ? "Editar régimen aduanero" : "Nuevo régimen aduanero" }}
          </v-card-title>
          <v-card-text class="px-6">
            <v-text-field
              id="aduana-regime-name"
              v-model="draft.name"
              label="Nombre"
              :rules="nameRules"
              :counter="NAME_MAX"
              :maxlength="NAME_MAX"
            />
            <v-checkbox
              v-model="draft.is_default"
              label="Predeterminado"
              hint="Las cotizaciones nuevas lo eligen solo."
              persistent-hint
            />
            <v-switch
              v-model="draft.active"
              label="Activo"
              color="success"
              :rules="activeRules"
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
              {{ isEditing ? "Guardar cambios" : "Crear régimen" }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-form>
    </v-dialog>
  </v-card>
</template>
