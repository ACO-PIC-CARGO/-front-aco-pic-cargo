<script setup lang="ts">
import { shallowRef, watch } from "vue";
import { useDisplay } from "vuetify";
import { useAppStore } from "@/stores/app";
import { useEntitiesStore } from "@/stores/entities";
import type { ClienteListado } from "@/types/entidades";

const open = defineModel<boolean>({ required: true });
const emit = defineEmits<{ select: [client: ClienteListado] }>();

const appStore = useAppStore();
const entitiesStore = useEntitiesStore();
const { xs } = useDisplay();
const search = shallowRef("");
const loading = shallowRef(false);
const headers = [
  { title: "Documento", key: "document" },
  { title: "Nombre", key: "nombrecompleto" },
  { title: "Teléfono", key: "phone" },
  { title: "", key: "action", sortable: false, align: "end" },
] as const;

async function load() {
  loading.value = true;
  await appStore._getEntitiesCliente();
  loading.value = false;
}

function choose(client: ClienteListado) {
  emit("select", client);
  open.value = false;
}

watch(open, (isOpen) => {
  if (!isOpen) return;
  search.value = "";
  load();
});

// The shared "new client" modal raises this flag after saving; the new client is chosen right away.
watch(
  () => appStore.registroClienteFlag,
  async () => {
    if (!open.value) return;
    await load();
    const created = (appStore.itemsEntities as ClienteListado[]).find((client) => client.id == entitiesStore.id);
    if (created) choose(created);
  },
);
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="900"
    :fullscreen="xs"
  >
    <v-card>
      <v-card-title class="d-flex flex-wrap align-center ga-2 pt-5 px-6">
        Buscar cliente
        <v-spacer />
        <v-btn
          color="success"
          size="small"
          prepend-icon="mdi-account-plus"
          @click="appStore.modalEntitie = true"
        >
          Nuevo cliente
        </v-btn>
      </v-card-title>
      <v-card-text class="px-6">
        <v-text-field
          v-model="search"
          label="Buscar por nombre, documento o teléfono"
          prepend-inner-icon="mdi-magnify"
          clearable
        />
        <v-data-table
          :headers="headers"
          :items="appStore.itemsEntities as ClienteListado[]"
          :search="search"
          :loading="loading"
          loading-text="Buscando clientes…"
          no-data-text="No encontramos clientes con esa búsqueda. Revisa el texto o crea un cliente nuevo."
          @dblclick:row="(_event: unknown, { item }: { item: ClienteListado }) => choose(item)"
        >
          <template #[`item.action`]="{ item }">
            <v-btn
              size="small"
              color="success"
              variant="tonal"
              @click="choose(item)"
            >
              Elegir
            </v-btn>
          </template>
        </v-data-table>
      </v-card-text>
      <v-card-actions class="px-6 pb-5">
        <v-spacer />
        <v-btn
          variant="text"
          @click="open = false"
        >
          Cerrar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
