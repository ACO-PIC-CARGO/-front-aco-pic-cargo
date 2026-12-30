<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { pedirDatosProveedor } from "@/composables/useDatosContacto";
import { useDebouncedSearch } from "@/composables/useDebouncedSearch";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { useProveedorStore } from "@/stores/proveedor";
import { withChosenOption } from "@/utils/selectOptions";
import { serverSearchText } from "@/utils/serverSearch";
import AduanaProviderDialog from "./AduanaProviderDialog.vue";

interface ProviderOption {
  id: number;
  name: string;
}

defineOptions({ inheritAttrs: false });

const providerId = defineModel<number | null>("providerId", { required: true });
const provider = defineModel<string | null>("provider", { required: true });

const proveedorStore = useProveedorStore();
const store = useAduanaQuoteStore();
const { can } = usePermissions();
const canRegister = computed(() => !store.readonly && can("aduanaQuoteNew", "NUEVO"));
const registering = shallowRef(false);
const items = computed(
  () =>
    withChosenOption(
      proveedorStore.lstProveedores.map((item) => ({ id: item.id, name: item.namelong ?? "" })),
      providerId.value,
      provider.value,
    ) as ProviderOption[],
);

const load = (search: string | null) => proveedorStore.obtenerProveedorPricing({ id: "", search });

const search = useDebouncedSearch((text: string | null) => {
  const wanted = serverSearchText(text, items.value, (item) => item.name);
  if (wanted) load(wanted);
});

function choose(chosen: ProviderOption | null) {
  providerId.value = chosen?.id ?? null;
  provider.value = chosen?.name ?? null;
  void pedirDatosProveedor(chosen);
}
</script>

<template>
  <v-autocomplete
    v-bind="$attrs"
    :model-value="providerId"
    :items="items"
    item-title="name"
    item-value="id"
    density="compact"
    menu-icon=""
    no-filter
    no-data-text="No encontramos proveedores con ese nombre."
    @update:model-value="choose(items.find((item) => item.id === $event) ?? null)"
    @update:search="search"
    @update:menu="$event && load(null)"
  >
    <template
      v-if="canRegister"
      #append-inner
    >
      <v-icon
        icon="mdi-plus"
        aria-label="Registrar un proveedor"
        @mousedown.stop
        @click.stop="registering = true"
      />
    </template>
  </v-autocomplete>
  <AduanaProviderDialog
    v-if="canRegister"
    v-model="registering"
    @select="choose"
  />
</template>
