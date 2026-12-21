<script setup lang="ts">
// Listado de houses: mismo panel de filtros que la Lista de Expedientes y el Reporte Control de File,
// con Exp. Máster y Cliente del House arriba.
import { useAppStore } from "@/stores/app";
import { useHousesStore } from "@/stores/houses";
import FiltroExpedientesPanel from "./FiltroExpedientesPanel.vue";
import { emptyHouseFilter } from "@/components/HouseFile/houseListFilters";

const appStore = useAppStore();
const housesStore = useHousesStore();

async function filtrar() {
  appStore.spiner = true;
  await housesStore.listarHouse(housesStore.house_filtro);
  appStore.spiner = false;
  housesStore.house_filtrarData = false;
}
async function limpiar() {
  housesStore.house_filtro = emptyHouseFilter();
  await filtrar();
}
</script>

<template>
  <FiltroExpedientesPanel
    v-model="housesStore.house_filtro"
    titulo="EXPEDIENTES HOUSE"
    @aceptar="filtrar()"
    @limpiar="limpiar()"
    @cerrar="housesStore.house_filtrarData = false"
  >
    <template #inicio>
      <v-autocomplete
        v-model="housesStore.house_filtro.id_master"
        :items="appStore.itemsMasterList"
        item-title="code_master"
        item-value="id"
        label="Exp. Máster"
        prepend-inner-icon="mdi-folder-outline"
        no-data-text="No hay un expediente con ese código"
        variant="outlined"
        density="comfortable"
        clearable
        class="fm__campo"
      />
      <v-autocomplete
        v-model="housesStore.house_filtro.id_cliente"
        :items="appStore.clientes"
        item-title="namelong"
        item-value="id"
        label="Cliente del House"
        prepend-inner-icon="mdi-account-box-outline"
        no-data-text="No hay un cliente con ese nombre"
        variant="outlined"
        density="comfortable"
        clearable
        class="fm__campo"
      />
    </template>
  </FiltroExpedientesPanel>
</template>
