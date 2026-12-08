<script setup lang="ts">
import { defineAsyncComponent, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import { useAppStore } from "@/stores/app";
import { useCalculadorasStore } from "@/stores/calculadoras";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const SectionCalculadora = defineAsyncComponent(() =>
  import("../../../components/Calculadora/SectionCalculadora.vue"));
const Servicios = defineAsyncComponent(() =>
  import("../../../components/Calculadora/ServiciosCalculadora.vue"));
const CostosCalculadora = defineAsyncComponent(() =>
  import("../../../components/Calculadora/CostosCalculadora.vue"));
const FleteComponent = defineAsyncComponent(() =>
  import("../../../components/Calculadora/FleteComponent.vue"));
const FleteListComponent = defineAsyncComponent(() =>
  import("../../../components/Calculadora/FleteListComponent.vue"));
const ProfitCalculadora = defineAsyncComponent(() =>
  import("../../../components/Calculadora/ProfitCalculadora.vue"));
const TransporteCalculadora = defineAsyncComponent(() =>
  import("../../../components/Calculadora/TransporteCalculadora.vue"));
const Configuracion = defineAsyncComponent(() =>
  import("../../../components/Calculadora/ConfiguracionCalculadora.vue"));
const FleteGrupal = defineAsyncComponent(() =>
  import("../../../components/Calculadora/FleteGrupal.vue"));

const calculadorasStore = useCalculadorasStore();
const appStore = useAppStore();

// El aviso de vigencia del Main puede abrir directamente la pestaña de Flete Grupal (?tab=fletegrup)
const tab = ref(useRoute().query.tab === "fletegrup" ? "fletegrup" : "fletelst");
const id_modality = 1;
const data = ref({
  shimpent: "LCL",
  id_modality: 1,
});

function handleFleteActualizado() {
  calculadorasStore.getCostosList(data.value);
}

onMounted(async () => {

  await Promise.all([
    calculadorasStore.getOpciones(),
    appStore._getModality(),
    appStore._getPais(),
    calculadorasStore.GetTipoCosto(data.value),
    calculadorasStore.GetCalcServicio(),
    calculadorasStore.GetCalcMultiplicador(data.value),
    calculadorasStore.GetCotCostos(),
    calculadorasStore.getCostosList(data.value),
    calculadorasStore.getProfitList(data.value),
    calculadorasStore.getDepartamentos(data.value),
    calculadorasStore.getTransporte(data.value),
  ]);
});
</script>

<template>
  <v-card>
    <v-container fluid>
      <v-tabs
        bg-color="#B71C1C"
        color="white"
        center-active
        align-tabs="center"
        slider-color="red"
        v-model="tab"
      >
        <v-tab
          base-color="rgba(255, 255, 255, 0.6)"
          value="flete"
        >
          Carga Masiva Flete
        </v-tab>
        <v-tab
          base-color="rgba(255, 255, 255, 0.6)"
          value="config"
        >
          Configuración
        </v-tab>
        <v-tab
          base-color="rgba(255, 255, 255, 0.6)"
          value="fletelst"
        >
          Listado Fletes
        </v-tab>
        <v-tab
          base-color="rgba(255, 255, 255, 0.6)"
          value="fletegrup"
        >
          Listado Fletes Grupal
        </v-tab>
        <!-- <v-tab base-color="rgba(255, 255, 255, 0.6)" href="#section">Secciones </v-tab> -->
        <!-- <v-tab base-color="rgba(255, 255, 255, 0.6)" href="#serv">Servicios </v-tab> -->
        <!-- <v-tab base-color="rgba(255, 255, 255, 0.6)" href="#cost">Costos Fijos</v-tab> -->
        <!-- <v-tab base-color="rgba(255, 255, 255, 0.6)" href="#profit">Profit</v-tab> -->
        <v-tab
          base-color="rgba(255, 255, 255, 0.6)"
          value="Transporte"
        >
          Transporte
        </v-tab>
      </v-tabs>
      <v-tabs-window v-model="tab">
        <v-tabs-window-item value="fletelst">
          <FleteListComponent
            type="LCL"
            :id_modality="id_modality"
            @flete-actualizado="handleFleteActualizado"
          />
        </v-tabs-window-item>
        <v-tabs-window-item value="config">
          <Configuracion
            type="LCL"
            :id_modality="id_modality"
          />
        </v-tabs-window-item>
        <!-- <v-tab-item value="section">
          <SectionCalculadora type="LCL" :id_modality="id_modality" />
        </v-tab-item> -->
        <v-tabs-window-item value="serv">
          <Servicios
            type="LCL"
            :id-modality="id_modality"
          />
        </v-tabs-window-item>
        <v-tabs-window-item value="cost">
          <CostosCalculadora
            type="LCL"
            :id-modality="id_modality"
          />
        </v-tabs-window-item>
        <v-tabs-window-item value="profit">
          <ProfitCalculadora
            type="LCL"
            :id-modality="id_modality"
          />
        </v-tabs-window-item>
        <v-tabs-window-item value="flete">
          <FleteComponent
            type="LCL"
            :id-modality="id_modality"
          />
        </v-tabs-window-item>
        <v-tabs-window-item value="fletegrup">
          <FleteGrupal
            type="LCL"
            :id_modality="id_modality"
          />
        </v-tabs-window-item>
        <v-tabs-window-item value="Transporte">
          <TransporteCalculadora
            type="LCL"
            :id-modality="id_modality"
          />
        </v-tabs-window-item>
      </v-tabs-window>
    </v-container>
  </v-card>
</template>

<style>
.Active {
  background: #1b5e20 !important;
  color: #ffffff !important;
}
.Inactive {
  background: #c8e6c9 !important;
  color: #424242 !important;
}
</style>
