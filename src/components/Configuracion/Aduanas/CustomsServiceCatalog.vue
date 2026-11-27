<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef } from "vue";
import { storeToRefs } from "pinia";
import { useDisplay } from "vuetify";
import Swal from "sweetalert2";
import { useDialogSave } from "@/composables/useDialogSave";
import { usePermissions } from "@/composables/usePermissions";
import { useCustomsCatalogStore } from "@/stores/customsCatalog";
import type { CustomsService, CustomsServiceForm } from "@/types/customsCatalog";
import { hasFailed, notifySuccess } from "@/utils/request";

const SCREEN = "customsServices";
const NAME_MAX = 100;
const headers = [
  { title: "Orden", key: "position", width: "10%" },
  { title: "Servicio", key: "name" },
  { title: "Estado", key: "active", width: "15%" },
  { title: "Acciones", key: "actions", sortable: false, align: "end" },
] as const;

const store = useCustomsCatalogStore();
const { services } = storeToRefs(store);
const { smAndDown, xs } = useDisplay();
const { can } = usePermissions();
const canCreate = can(SCREEN, "NUEVO");
const canEdit = can(SCREEN, "MODIFICAR");
const canDelete = can(SCREEN, "ELIMINAR");

const loading = shallowRef(false);
const dialog = shallowRef(false);
const draft = ref<CustomsServiceForm>({ id: null, name: "", position: 0, active: true });
const form = useTemplateRef("form");
const { saving, serverError, save } = useDialogSave(dialog, form, persist);
const isEditing = computed(() => Boolean(draft.value.id));
const emptyText = computed(() =>
  canCreate
    ? "Aún no hay servicios de aduana. Crea el primero para poder registrar costos predefinidos."
    : "Aún no hay servicios de aduana.",
);
const nameRules = [(value: string) => value.trim().length > 0 || "Escribe el nombre del servicio."];

async function load() {
  loading.value = true;
  const answer = await store.loadServices();
  loading.value = false;
  if (hasFailed(answer)) Swal.fire({ icon: "error", text: answer.mensaje });
}

async function persist() {
  const answer = await store.saveService(draft.value);
  if (!answer.estadoflag) return answer.mensaje;
  notifySuccess(answer.mensaje);
  await load();
  return null;
}

async function openDialog(service: CustomsService | null) {
  draft.value = service
    ? { id: service.id, name: service.name, position: service.position, active: service.active }
    : { id: null, name: "", position: services.value.length + 1, active: true };
  serverError.value = "";
  dialog.value = true;
  await nextTick();
  form.value?.resetValidation();
}

async function remove(service: CustomsService) {
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    titleText: `¿Eliminar el servicio «${service.name}»?`,
    text: "Ya no podrás elegirlo en los costos predefinidos.",
    showCancelButton: true,
    confirmButtonText: "Eliminar",
    cancelButtonText: "Cancelar",
  });
  if (!isConfirmed) return;
  const answer = await store.removeService(service.id);
  if (answer.estadoflag) notifySuccess(answer.mensaje);
  else Swal.fire({ icon: "warning", text: answer.mensaje });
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
        Nuevo servicio
      </v-btn>
    </div>

    <v-data-table
      :headers="headers"
      :items="services"
      item-value="id"
      :loading="loading"
      :mobile="smAndDown"
      loading-text="Cargando servicios de aduana…"
      :no-data-text="emptyText"
      class="elevation-1"
    >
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
            v-if="canDelete && !item.in_use"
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
            {{ isEditing ? "Editar servicio de aduana" : "Nuevo servicio de aduana" }}
          </v-card-title>
          <v-card-text class="px-6">
            <v-text-field
              id="customs-service-name"
              v-model="draft.name"
              label="Nombre"
              :rules="nameRules"
              :counter="NAME_MAX"
              :maxlength="NAME_MAX"
            />
            <v-text-field
              id="customs-service-position"
              v-model="draft.position"
              label="Orden"
              type="number"
              min="0"
              hint="Orden en que aparece en la cotización."
              persistent-hint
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
              {{ isEditing ? "Guardar cambios" : "Crear servicio" }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-form>
    </v-dialog>
  </v-card>
</template>
