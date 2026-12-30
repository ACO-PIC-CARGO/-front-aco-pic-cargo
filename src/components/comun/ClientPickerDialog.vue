<script setup lang="ts">
import { shallowRef, watch } from "vue";
import { useAppStore } from "@/stores/app";
import { useEntitiesStore } from "@/stores/entities";
import { useDebouncedSearch } from "@/composables/useDebouncedSearch";
import { pedirDatosCliente } from "@/composables/useDatosContacto";
import { request } from "@/utils/request";
import type { ClienteListado } from "@/types/entidades";

// Buscar Cliente: búsqueda y paginación en el servidor (la empresa puede tener 10k+ clientes).
// Al escribir se espera a que el usuario pare (debounce) antes de buscar.

type ClienteBuscado = ClienteListado & { total?: number | string };

const open = defineModel<boolean>({ required: true });
defineProps<{ canCreate: boolean }>();
const emit = defineEmits<{ select: [client: ClienteListado] }>();

const SEARCH_WAIT_MS = 400;
const appStore = useAppStore();
const entitiesStore = useEntitiesStore();
const search = shallowRef("");
const page = shallowRef(1);
const itemsPerPage = shallowRef(10);
const items = shallowRef<ClienteListado[]>([]);
const total = shallowRef(0);
const loading = shallowRef(false);
const error = shallowRef("");
const headers = [
  { title: "Documento", key: "document", sortable: false },
  { title: "Nombres (s)", key: "nombrecompleto", sortable: false },
  { title: "Teléfono", key: "phone", sortable: false },
  { title: "", key: "action", sortable: false, align: "end" },
] as const;
const pageSizes = [10, 25, 50, 100];

// Solo vale la última búsqueda: una respuesta lenta de una búsqueda anterior no pisa la actual.
let lastRequest = 0;

async function fetchClients(
  params: Record<string, string | number>,
): Promise<{ error: string } | { rows: ClienteBuscado[]; total: number }> {
  const response = await request<ClienteBuscado>({ method: "get", url: "buscar_clientes", params });
  if (!response.estadoflag) return { error: response.mensaje || "No pudimos cargar los clientes. Intenta de nuevo." };
  return { rows: response.data, total: Number(response.data[0]?.total ?? 0) };
}

async function load() {
  const current = ++lastRequest;
  loading.value = true;
  error.value = "";
  const result = await fetchClients({ search: search.value.trim(), page: page.value, limit: itemsPerPage.value });
  if (current !== lastRequest) return;
  loading.value = false;
  if ("error" in result) {
    items.value = [];
    total.value = 0;
    error.value = result.error;
    return;
  }
  items.value = result.rows;
  total.value = result.total;
}

const searchLater = useDebouncedSearch(() => {
  page.value = 1;
  void load();
}, SEARCH_WAIT_MS);

function onSearch() {
  loading.value = true;
  searchLater();
}

function onOptions(options: { page: number; itemsPerPage: number }) {
  if (options.page === page.value && options.itemsPerPage === itemsPerPage.value) return;
  page.value = options.itemsPerPage === itemsPerPage.value ? options.page : 1;
  itemsPerPage.value = options.itemsPerPage;
  void load();
}

async function choose(client: ClienteListado) {
  emit("select", client);
  open.value = false;
  // Si completó los datos en el aviso, la pantalla recibe el teléfono nuevo
  const datos = await pedirDatosCliente(client.id);
  if (datos?.telefono) emit("select", { ...client, phone: datos.telefono });
}

watch(open, (isOpen) => {
  if (!isOpen) return;
  search.value = "";
  page.value = 1;
  void load();
});

// The shared "new client" modal raises this flag after saving; the new client is chosen right away.
watch(
  () => appStore.registroClienteFlag,
  async () => {
    if (!open.value || !entitiesStore.id) return;
    loading.value = true;
    const result = await fetchClients({ page: 1, limit: 10, id: entitiesStore.id });
    loading.value = false;
    const created = "rows" in result ? result.rows[0] : undefined;
    if (created) choose(created);
    else void load();
  },
);
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="1100"
    scrollable
  >
    <v-card>
      <v-card-title class="d-flex align-center flex-wrap ga-2 pt-4">
        Buscar Cliente
        <v-spacer />
        <v-btn
          v-if="canCreate"
          color="success"
          size="small"
          prepend-icon="mdi-account-plus"
          @click="appStore.modalEntitie = true"
        >
          Nuevo Cliente
        </v-btn>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="Cerrar"
          @click="open = false"
        />
      </v-card-title>
      <v-card-text>
        <v-text-field
          v-model="search"
          label="Buscar por nombre, documento o teléfono"
          prepend-inner-icon="mdi-magnify"
          variant="outlined"
          density="comfortable"
          clearable
          autofocus
          hide-details
          class="mb-3"
          @update:model-value="onSearch"
        />
        <v-alert
          v-if="error"
          type="warning"
          variant="tonal"
          density="compact"
          class="mb-3"
          :text="error"
        />
        <v-data-table-server
          :headers="headers"
          :items="items"
          :items-length="total"
          :page="page"
          :items-per-page="itemsPerPage"
          :items-per-page-options="pageSizes"
          :loading="loading"
          item-value="id"
          density="comfortable"
          hover
          loading-text="Buscando clientes..."
          no-data-text="No encontramos clientes con esa búsqueda. Revisa el texto o crea un cliente nuevo."
          items-per-page-text="Clientes por página:"
          @update:options="onOptions"
          @dblclick:row="(_event: unknown, { item }: { item: ClienteListado }) => choose(item)"
        >
          <template #[`item.document`]="{ item }">
            {{ item.document || "—" }}
          </template>
          <template #[`item.phone`]="{ item }">
            {{ item.phone || "—" }}
          </template>
          <template #[`item.action`]="{ item }">
            <v-btn
              size="small"
              color="success"
              prepend-icon="mdi-account-check"
              @click="choose(item)"
            >
              Seleccionar
            </v-btn>
          </template>
        </v-data-table-server>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>
