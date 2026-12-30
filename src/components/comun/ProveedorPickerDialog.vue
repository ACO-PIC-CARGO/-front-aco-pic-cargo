<script setup lang="ts">
import { defineAsyncComponent, shallowRef, watch } from "vue";
import { useDisplay } from "vuetify";
import { pedirDatosProveedor } from "@/composables/useDatosContacto";
import { useDebouncedSearch } from "@/composables/useDebouncedSearch";
import { buscarProveedores } from "@/components/ComunicacionProveedor/comunicacionProveedor";
import type { ProveedorBuscado } from "@/components/ComunicacionProveedor/comunicacionProveedor";

// Buscar Proveedor (como "Buscar Cliente" de Pricing): búsqueda y paginación en el servidor (miles de proveedores);
// se elige uno de la lista o se crea uno nuevo con la ficha de proveedor, que queda elegido al guardarse.
const AduanaProviderDialog = defineAsyncComponent(() => import("@/components/folderAduanaQuote/AduanaProviderDialog.vue"));

const open = defineModel<boolean>({ required: true });
defineProps<{ canCreate: boolean }>();
const emit = defineEmits<{ select: [provider: ProveedorBuscado] }>();

const SEARCH_WAIT_MS = 400;
const { smAndDown } = useDisplay();
const search = shallowRef("");
const page = shallowRef(1);
const itemsPerPage = shallowRef(10);
const items = shallowRef<ProveedorBuscado[]>([]);
const total = shallowRef(0);
const loading = shallowRef(false);
const error = shallowRef("");
const creating = shallowRef(false);
const headers = [
  { title: "Correlativo", key: "correlativo", sortable: false },
  { title: "Proveedor", key: "nombrecompleto", sortable: false },
  { title: "Tipo", key: "tipo_proveedor", sortable: false },
  { title: "Teléfono", key: "telefono", sortable: false },
  { title: "", key: "action", sortable: false, align: "end" },
] as const;
const pageSizes = [10, 25, 50, 100];

// Solo vale la última búsqueda: una respuesta lenta de una búsqueda anterior no pisa la actual.
let lastRequest = 0;
async function load() {
  const current = ++lastRequest;
  loading.value = true;
  error.value = "";
  const response = await buscarProveedores({ search: search.value.trim() || undefined, page: page.value, limit: itemsPerPage.value });
  if (current !== lastRequest) return;
  loading.value = false;
  if (!response.estadoflag) {
    items.value = [];
    total.value = 0;
    error.value = response.mensaje || "No pudimos cargar los proveedores. Intenta de nuevo.";
    return;
  }
  items.value = response.data;
  total.value = Number(response.data[0]?.total ?? 0);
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

function choose(provider: ProveedorBuscado) {
  emit("select", provider);
  open.value = false;
  void pedirDatosProveedor(provider.id);
}

// El recién creado (o el existente que la ficha detectó por su nombre) se busca por id y queda elegido
async function onCreated(provider: { id: number }) {
  loading.value = true;
  const response = await buscarProveedores({ id: provider.id, page: 1, limit: 1 });
  loading.value = false;
  const found = response.estadoflag ? response.data[0] : undefined;
  if (found) choose(found);
  else void load();
}

watch(open, (isOpen) => {
  if (!isOpen) return;
  search.value = "";
  page.value = 1;
  void load();
});
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="1100"
    :fullscreen="smAndDown"
    scrollable
  >
    <v-card>
      <v-card-title class="d-flex align-center flex-wrap ga-2 pt-4">
        Buscar Proveedor
        <v-spacer />
        <v-btn
          v-if="canCreate"
          color="success"
          size="small"
          prepend-icon="mdi-account-plus"
          @click="creating = true"
        >
          Nuevo Proveedor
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
          label="Buscar por nombre, documento, correlativo o producto que vende"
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
          loading-text="Buscando proveedores..."
          no-data-text="No encontramos proveedores con esa búsqueda. Revisa el texto o crea un proveedor nuevo."
          items-per-page-text="Proveedores por página:"
          page-text="{0}-{1} de {2}"
          @update:options="onOptions"
          @dblclick:row="(_event: unknown, { item }: { item: ProveedorBuscado }) => choose(item)"
        >
          <template #[`item.correlativo`]="{ item }">
            <span class="text-no-wrap">{{ item.correlativo || "—" }}</span>
          </template>
          <template #[`item.nombrecompleto`]="{ item }">
            <div class="font-weight-bold">
              {{ item.nombrecompleto }}
            </div>
            <div
              v-if="item.documento"
              class="text-body-small text-medium-emphasis"
            >
              {{ item.documento }}
            </div>
          </template>
          <template #[`item.tipo_proveedor`]="{ item }">
            {{ item.tipo_proveedor || "—" }}
          </template>
          <template #[`item.telefono`]="{ item }">
            <span class="text-no-wrap">{{ item.telefono || "—" }}</span>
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
    <AduanaProviderDialog
      v-if="creating"
      v-model="creating"
      @select="onCreated"
    />
  </v-dialog>
</template>
