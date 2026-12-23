<script setup lang="ts">
import { defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { useRoute } from "vue-router";
import { useAppStore } from "@/stores/app";
import { useMasterusuariosStore } from "@/stores/masterusuarios";
import { useEnterprisesStore } from "@/stores/enterprises";
import { usePricingStore } from "@/stores/pricing";
import Swal from "sweetalert2";
import { returnToQuoteList } from "@/utils/quoteScreen";
import { usePermissions } from "@/composables/usePermissions";
import CreatedAduanaQuoteChip from "@/components/quoteConsolidation/CreatedAduanaQuoteChip.vue";
import QuoteConsolidationChip from "@/components/quoteConsolidation/QuoteConsolidationChip.vue";
import QuoteConsolidationControl from "@/components/quoteConsolidation/QuoteConsolidationControl.vue";
import type { QuotePair } from "@/components/quoteConsolidation/quoteConsolidationApi";

const DatosPrincipales = defineAsyncComponent(
  () =>
    import(
      "../../components/folderPricing/VerComponent/DatosPrincipalesComponent.vue"
    ),
);
const DatosCarga = defineAsyncComponent(
  () =>
    import(
      "../../components/folderPricing/VerComponent/DatosCargaComponent.vue"
    ),
);
const Services = defineAsyncComponent(
  () =>
    import(
      "../../components/folderPricing/VerComponent/ServicesComponent.vue"
    ),
);
const Costos = defineAsyncComponent(
  () =>
    import(
      "../../components/folderPricing/VerComponent/DatosCostosComponent.vue"
    ),
);
const Notas = defineAsyncComponent(
  () =>
    import("../../components/folderPricing/VerComponent/NotasComponent.vue"),
);
const Instructivo = defineAsyncComponent(
  () =>
    import(
      "../../components/folderPricing/VerComponent/InstructivoComponent.vue"
    ),
);
const Comparativa = defineAsyncComponent(
  () =>
    import("@/components/folderPricing/VerComponent/ComparativaComponent.vue"),
);
import BottomBarsSpacer from "@/components/folderPricing/BottomBarsSpacer.vue";
import ImportantNoteField from "@/components/folderPricing/InternalCommunication/ImportantNoteField.vue";
const InternalCommunicationBar = defineAsyncComponent(
  () => import("@/components/folderPricing/InternalCommunication/InternalCommunicationBar.vue"),
);
const QuoteClientHistoryPanel = defineAsyncComponent(
  () => import("@/components/folderPricing/QuoteClientHistory/QuoteClientHistoryPanel.vue"),
);

const route = useRoute();
const appStore = useAppStore();
const pricingStore = usePricingStore();
const enterprisesStore = useEnterprisesStore();
const masterusuariosStore = useMasterusuariosStore();
const { can } = usePermissions();
const canConsolidate = can("lstQuote", "MODIFICAR") || can("lstQuote", "NUEVO") || can("newQuote", "NUEVO");

const notas = useTemplateRef<{ abrirModalTipoReportePreview: () => void }>("notas");
const editable1 = true;
const verFlag = ref(true);
const mostrarStepS = ref(false);
let leftScreen = false;

onBeforeUnmount(() => {
  leftScreen = true;
});

/** Unifying and undoing change the quote's services and costs, so it is read again, with what its other steps build from them. */
async function onPairChanged(pair: QuotePair | null) {
  pricingStore.quotePair = pair;
  await pricingStore.getQuote({ id: route.params.id as string });
  pricingStore.actualizarComparativa = !pricingStore.actualizarComparativa;
  await pricingStore.generaInstructivoparaguardata();
}

onMounted(async () => {
  appStore.spiner = true;
  verFlag.value = false;
  pricingStore.page = 1;
  let quoteProblem: string | null = null;
  try {
    [quoteProblem] = await Promise.all([
      pricingStore.getQuote({ id: route.params.id as string }),
      pricingStore.getShipment(),
    ]);
  } finally {
    appStore.spiner = false;
  }
  if (quoteProblem) {
    await returnToQuoteList(quoteProblem);
    return;
  }

  appStore.mainTitle = `VER  COTIZACIÓN - ${pricingStore.nro_quote}`;
  verFlag.value = true;

  // Buscar el tipo de carga y validar que existe
  const tipoCargaItem = pricingStore.listShipment.find(
    (v) => v.id == pricingStore.datosPrincipales.idtipocarga,
  );

  const idTipoCarga = tipoCargaItem ? tipoCargaItem.id_transport : null;

  // Solo cargar puertos si tenemos un id_transport válido
  const promisesToLoad: Promise<unknown>[] = [
    pricingStore.getMarketingList(),
    pricingStore.getQuoteStatus(),
    pricingStore.getModality(),
    pricingStore.getIncoterms(),
    pricingStore.getPersonalPricing(),
    pricingStore.getMultiplicador(),
    appStore.cargarProveedores(),
    pricingStore.getBegEndList(),
    pricingStore.getTipoCostos(),
    masterusuariosStore.cargarMasterDetallePercepcionAduana(),
    enterprisesStore.obtenerImpuestoXEmpresa(),
    pricingStore.getInstructivoId({ id: route.params.id as string }),
  ];

  // Agregar carga de puertos solo si tenemos id_transport
  if (idTipoCarga) {
    promisesToLoad.unshift(
      pricingStore.getPortBegin({
        id_transport: idTipoCarga,
        id: pricingStore.datosPrincipales.idorigen,
      }),
      pricingStore.getPortEnd({
        id_transport: idTipoCarga,
        id: pricingStore.datosPrincipales.iddestino,
      }),
    );
  }
  const loads = await Promise.allSettled(promisesToLoad);
  if (loads.some((load) => load.status === "rejected")) {
    Swal.fire({
      icon: "warning",
      text: "No pudimos cargar todos los datos de esta cotización. Recarga la página para verla completa.",
    });
  }
  mostrarStepS.value = true;

  pricingStore.llenadoCostos = false;
  pricingStore.actualizarCostosFlag = !pricingStore.actualizarCostosFlag;
  pricingStore.actualizarComparativa = !pricingStore.actualizarComparativa;
  setTimeout(async () => {
    if (!leftScreen) await pricingStore.generaInstructivo();
  }, 1000);
  pricingStore.actualizarCostosFlag = false;
  pricingStore.step2 = true;

  // await this.getImpuestos();
  // await this.getCargarMasterDetalleNotasCotizacion();
  // await this._getEntities();

  pricingStore.actualizarCostosFlag = !pricingStore.actualizarCostosFlag;

  appStore.drawer = false;
  if (route.params.step) {
    nextTick(() => {
      setTimeout(() => {
        pricingStore.e1 = route.params.step ? Number(route.params.step) : 1;
      }, 100);
    });
  }
  if (!pricingStore.aprobadoflag && pricingStore.opcionCostos.some((option) => option.selected)) {
    await pricingStore.GuardaCostosFinalesQuote();
  }
});
</script>

<template>
  <v-container
    fluid
    class="pa-0"
    v-if="verFlag"
  >
    <Teleport
      defer
      to="#quote-bar-slot"
    >
      <QuoteConsolidationChip
        v-if="pricingStore.quotePair"
        side="pricing"
        :pair="pricingStore.quotePair"
        class="mx-2"
        bar
      />
    </Teleport>
    <CreatedAduanaQuoteChip :quote-id="String(route.params.id)" />
    <v-card elevation="5">
      <v-stepper
        v-model="pricingStore.e1"
        non-linear
      >
        <v-stepper-header>
          <v-stepper-item
            complete
            :value="1"
            title="Datos de la Carga"
            :editable="editable1"
          />

          <v-divider />

          <v-stepper-item
            complete
            :value="2"
            title="costos de la Cotización"
            editable
          />

          <v-divider />
          <v-stepper-item
            :value="3"
            title="Comparativa"
            complete
            editable
          />
          <v-divider />
          <v-stepper-item
            complete
            :value="4"
            title="Notas y Enviar a Cliente"
            editable
          />
          <v-divider />

          <v-stepper-item
            complete
            :value="5"
            title="Enviar a Operaciones"
            editable
          />
          <v-stepper-item
            complete
            :value="6"
            title="Unificar Cotización"
            editable
          />
        </v-stepper-header>
        <!-- DATA -->
        <v-stepper-window>
          <v-stepper-window-item
            :value="1"
            eager
          >
            <v-row class="my-1">
              <v-col
                cols="12"
                md="6"
                class="pa-0"
              >
                <DatosPrincipales />
              </v-col>
              <v-col
                cols="12"
                md="6"
                class="pa-0"
              >
                <DatosCarga />
              </v-col>
              <v-col cols="12">
                <Services />
                <ImportantNoteField
                  class="mt-4"
                  :quote-id="Number(route.params.id) || null"
                />
              </v-col>
            </v-row>
          </v-stepper-window-item>
          <v-stepper-window-item
            :value="2"
            eager
          >
            <v-row class="my-1">
              <v-col cols="12">
                <Costos />
              </v-col>
            </v-row>
          </v-stepper-window-item>
          <v-stepper-window-item
            :value="3"
            eager
          >
            <Comparativa />
          </v-stepper-window-item>
          <v-stepper-window-item
            :value="4"
            eager
          >
            <Notas ref="notas" />
          </v-stepper-window-item>
          <v-stepper-window-item
            :value="5"
            eager
          >
            <Instructivo />
          </v-stepper-window-item>
          <v-stepper-window-item
            :value="6"
            eager
          >
            <QuoteConsolidationControl
              side="pricing"
              :quote-id="String(route.params.id)"
              :sent="Boolean(pricingStore.aprobadoflag)"
              :can-change="canConsolidate"
              @changed="onPairChanged"
              @preview="notas?.abrirModalTipoReportePreview()"
            />
          </v-stepper-window-item>
        </v-stepper-window>
      </v-stepper>
    </v-card>
    <BottomBarsSpacer />
    <InternalCommunicationBar
      :quote-id="Number(route.params.id) || null"
      :visible="Number(pricingStore.e1) <= 4"
    />
    <QuoteClientHistoryPanel
      :client-id="pricingStore.datosPrincipales.id_entitie"
      :visible="Number(pricingStore.e1) <= 4"
    />
  </v-container>
</template>

<style></style>
