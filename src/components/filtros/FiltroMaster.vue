<script setup lang="ts">
// Lista de Expedientes: usa el panel de filtros compartido con el Reporte Control de File.
import { useAppStore } from "@/stores/app";
import { useMastersStore } from "@/stores/masters";
import FiltroExpedientesPanel from "./FiltroExpedientesPanel.vue";
import { filtroExpedientesVacio } from "./filtroExpedientes";

const appStore = useAppStore();
const mastersStore = useMastersStore();

async function buscar() {
  appStore.spiner = true;

  mastersStore.master_filtro.pagina = 1;
  mastersStore.master_filtro.limite = 10;

  await mastersStore._getTotalMasterList();
  await appStore._getMasterList();

  mastersStore.master_filtrarData = !mastersStore.master_filtrarData;

  appStore.spiner = false;
}
async function limpiar() {
  Object.assign(mastersStore.master_filtro, filtroExpedientesVacio());
  await buscar();
}
</script>

<template>
  <FiltroExpedientesPanel
    v-model="mastersStore.master_filtro"
    @aceptar="buscar()"
    @limpiar="limpiar()"
    @cerrar="mastersStore.master_filtrarData = !mastersStore.master_filtrarData"
  />
</template>
