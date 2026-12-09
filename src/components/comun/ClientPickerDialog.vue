<script setup lang="ts">
import { shallowRef, watch } from "vue";
import { useAppStore } from "@/stores/app";
import { useEntitiesStore } from "@/stores/entities";
import type { ClienteListado } from "@/types/entidades";

const open = defineModel<boolean>({ required: true });
defineProps<{ canCreate: boolean }>();
const emit = defineEmits<{ select: [client: ClienteListado] }>();

const appStore = useAppStore();
const entitiesStore = useEntitiesStore();
const search = shallowRef("");
const loading = shallowRef(false);
const headers = [
  { title: "Documento", key: "document" },
  { title: "Nombres (s)", key: "nombrecompleto" },
  { title: "Teléfono", key: "phone" },
  { title: "", key: "action", sortable: false },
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
    max-width="80%"
  >
    <v-card>
      <v-card-title class="d-flex align-center flex-wrap">
        Buscar Cliente
        <v-spacer />
        <v-btn
          v-if="canCreate"
          color="success"
          size="small"
          @click="appStore.modalEntitie = true"
        >
          Nuevo Cliente
        </v-btn>
      </v-card-title>
      <v-card-text>
        <v-container>
          <v-text-field
            v-model="search"
            label="Buscar..."
            class="mb-4"
          />
          <v-data-table
            :headers="headers"
            :items="appStore.itemsEntities as ClienteListado[]"
            :search="search"
            :loading="loading"
            loading-text="Buscando Clientes..."
            no-data-text="No encontramos clientes con esa búsqueda. Revisa el texto o crea un cliente nuevo."
            @dblclick:row="(_event: unknown, { item }: { item: ClienteListado }) => choose(item)"
          >
            <template #[`item.action`]="{ item }">
              <v-btn
                size="small"
                color="success"
                @click="choose(item)"
              >
                Seleccionar
                <v-icon class="mx-2">
                  mdi-account-plus
                </v-icon>
              </v-btn>
            </template>
          </v-data-table>
        </v-container>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>
