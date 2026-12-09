<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useDisplay } from "vuetify";
import { usePricingStore } from "@/stores/pricing";
import { useEnterprisesStore } from "@/stores/enterprises";
import { calcularImpuestos, currencyFormat } from "@/utils/cotizacion";
import { useCotizacionCalculos } from "@/composables/useCotizacionCalculos";
import type { LineaInstructivo } from "@/types/cotizacion";
import { blockIncomeRows, blockTaxRows } from "@/components/quoteConsolidation/quoteConsolidationBlock";

// Instructivo de embarque · 04 Resumen financiero: totales de ingresos, costos e impuestos de la opción que se ve,
// con su detalle en un modal ("Ver detalles").
const props = defineProps<{ nroPropuesta: number | string | undefined }>();

const pricingStore = usePricingStore();
const enterprisesStore = useEnterprisesStore();
const { calcularTotalFleteVentaPorOpcion } = useCotizacionCalculos();
const { smAndDown } = useDisplay();
const preparando = ref(false);
const detalle = ref<"ingresos" | "costos" | "impuestos" | null>(null);
const abierto = computed({
  get: () => detalle.value !== null,
  set: (valor: boolean) => {
    if (!valor) detalle.value = null;
  },
});

const nombreImpuesto = computed(() => String(enterprisesStore.impuesto?.nombre_impuesto || "IGV"));
const numero = (valor: unknown) => {
  const n = Number(String(valor ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const formato = (valor: number) => currencyFormat(Math.round(valor * 100) / 100);
const fila = (valor: number) => valor.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const aprobacion = computed(() =>
  pricingStore.listIngresosInstructivoAprobar.find((item) => String(item.nro_propuesta) === String(props.nroPropuesta)),
);
const esConcepto = (linea: LineaInstructivo, campo: "descripcion" | "proveedor") =>
  !!linea.service && !["SubTotal", "TOTAL"].includes(String(linea[campo] ?? ""));

const ingresos = computed(() => [
  ...(aprobacion.value?.dataIngresos ?? [])
    .filter((linea) => esConcepto(linea, "descripcion"))
    .map((linea) => ({ concepto: String(linea.service), monto: numero(linea.valor), igv: numero(linea.igv), total: numero(linea.total) })),
  ...blockIncomeRows(pricingStore.aduanaBlock),
]);
const totalIngresos = computed(() => ({
  monto: ingresos.value.reduce((suma, l) => suma + l.monto, 0),
  igv: ingresos.value.reduce((suma, l) => suma + l.igv, 0),
  total: ingresos.value.reduce((suma, l) => suma + l.total, 0),
}));

const costosPorProveedor = computed(() => {
  const grupos = new Map<string, { concepto: string; monto: number; igv: number; total: number }[]>();
  for (const linea of aprobacion.value?.dataCostos ?? []) {
    if (!esConcepto(linea, "proveedor")) continue;
    const proveedor = String(linea.proveedor || "Sin proveedor");
    if (!grupos.has(proveedor)) grupos.set(proveedor, []);
    grupos.get(proveedor)!.push({ concepto: String(linea.service), monto: numero(linea.valor), igv: numero(linea.igv), total: numero(linea.total) });
  }
  return [...grupos.entries()].map(([proveedor, conceptos]) => ({
    proveedor,
    conceptos,
    total: conceptos.reduce((suma, l) => suma + l.total, 0),
  }));
});
const totalCostos = computed(() => {
  const conceptos = costosPorProveedor.value.flatMap((grupo) => grupo.conceptos);
  return {
    monto: conceptos.reduce((suma, l) => suma + l.monto, 0),
    igv: conceptos.reduce((suma, l) => suma + l.igv, 0),
    total: conceptos.reduce((suma, l) => suma + l.total, 0),
  };
});

// Impuestos de aduana: FOB, flete, seguro y CIF son la base del cálculo; el total suma del 05 en adelante.
const aduanaTaxes = computed(() => blockTaxRows(pricingStore.aduanaBlock));
const conImpuestos = computed(() =>
  pricingStore.aduanaBlock
    ? aduanaTaxes.value.length > 0
    : pricingStore.listServices.some((servicio) => String(servicio.code_service) === "15" && (servicio.status === true || servicio.status === 1)),
);
const impuestos = computed(() => {
  if (pricingStore.aduanaBlock) return aduanaTaxes.value;
  const opcion = pricingStore.opcionCostos.find((item) => String(item.nro_propuesta) === String(props.nroPropuesta));
  if (!conImpuestos.value || !opcion) return [];
  const totalFlete = calcularTotalFleteVentaPorOpcion({ listCostos: opcion.listCostos });
  return (opcion.listImpuestos ?? [])
    .filter((item) => /^(0[1-9]|1[0-2])$/.test(String(item.codigo)))
    .sort((a, b) => String(a.codigo).localeCompare(String(b.codigo)))
    .map((item) => ({
      codigo: String(item.codigo),
      descripcion: String(item.descripcion ?? ""),
      porcentaje: ["01", "02", "04"].includes(String(item.codigo)) ? "—" : `${numero(item.codigo01)}%`,
      monto: numero(calcularImpuestos({
        impuestos: opcion.listImpuestos,
        item,
        totalFlete,
        datosPrincipales: pricingStore.datosPrincipales,
      })),
      base: Number(item.codigo) <= 4,
    }));
});
const totalImpuestos = computed(() => impuestos.value.filter((item) => !item.base).reduce((suma, item) => suma + item.monto, 0));

async function prepararDatos() {
  if (aprobacion.value || preparando.value) return;
  preparando.value = true;
  try {
    await pricingStore.generaInstructivoparaguardata();
  } finally {
    preparando.value = false;
  }
}
async function verDetalle(tipo: "ingresos" | "costos" | "impuestos") {
  detalle.value = tipo;
  if (tipo !== "impuestos") await prepararDatos();
}
onMounted(prepararDatos);

const tarjetas = computed(() => [
  { tipo: "ingresos" as const, titulo: "Ingresos", icono: "mdi-database-outline", total: totalIngresos.value.total },
  { tipo: "costos" as const, titulo: "Costos", icono: "mdi-cube-outline", total: totalCostos.value.total },
  ...(conImpuestos.value
    ? [{ tipo: "impuestos" as const, titulo: "Impuestos", icono: "mdi-percent-outline", total: totalImpuestos.value }]
    : []),
]);
const tituloDetalle = computed(() => ({ ingresos: "Detalle de Ingresos", costos: "Detalle de Costos", impuestos: "Detalle de Impuestos" })[detalle.value ?? "ingresos"]);
const iconoDetalle = computed(() => tarjetas.value.find((t) => t.tipo === detalle.value)?.icono ?? "mdi-cash");
</script>

<template>
  <div class="rf">
    <button
      v-for="tarjeta in tarjetas"
      :key="tarjeta.tipo"
      type="button"
      class="rf-card"
      :class="`rf-card--${tarjeta.tipo}`"
      @click="verDetalle(tarjeta.tipo)"
    >
      <div class="rf-card__main">
        <div class="rf-card__titulo">
          <v-icon size="24">
            {{ tarjeta.icono }}
          </v-icon>
          {{ tarjeta.titulo }}
        </div>
        <div class="rf-card__label">
          Total:
        </div>
        <div class="rf-card__total">
          <v-progress-circular
            v-if="preparando && tarjeta.tipo !== 'impuestos'"
            indeterminate
            size="20"
            width="2"
          />
          <template v-else>
            {{ formato(tarjeta.total) }}
          </template>
        </div>
      </div>
      <div class="rf-card__ver">
        Ver detalles
        <v-icon size="20">
          mdi-chevron-down
        </v-icon>
      </div>
    </button>

    <v-dialog
      v-model="abierto"
      :fullscreen="smAndDown"
      max-width="920"
      scrollable
    >
      <v-card
        class="rf-dlg"
        :class="`rf-dlg--${detalle}`"
      >
        <div class="rf-dlg__head">
          <span class="rf-dlg__icon"><v-icon size="26">{{ iconoDetalle }}</v-icon></span>
          <span class="rf-dlg__title">{{ tituloDetalle }}</span>
          <v-spacer />
          <v-btn
            icon="mdi-close"
            variant="text"
            aria-label="Cerrar"
            @click="abierto = false"
          />
        </div>
        <v-card-text class="rf-dlg__body">
          <div
            v-if="preparando && detalle !== 'impuestos'"
            class="rf-dlg__vacio"
          >
            <v-progress-circular
              indeterminate
              color="primary"
              size="28"
            />
            Calculando los montos de la cotización…
          </div>

          <!-- INGRESOS -->
          <template v-else-if="detalle === 'ingresos'">
            <div class="rf-tabla">
              <table>
                <thead>
                  <tr>
                    <th>Descripción</th>
                    <th class="num">
                      Monto Pr
                    </th>
                    <th class="num">
                      {{ nombreImpuesto }} Pr
                    </th>
                    <th class="num">
                      Total Pr
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(linea, i) in ingresos"
                    :key="i"
                  >
                    <td>{{ linea.concepto }}</td>
                    <td class="num">
                      {{ fila(linea.monto) }}
                    </td>
                    <td class="num">
                      {{ fila(linea.igv) }}
                    </td>
                    <td class="num">
                      {{ fila(linea.total) }}
                    </td>
                  </tr>
                  <tr v-if="!ingresos.length">
                    <td
                      colspan="4"
                      class="rf-tabla__vacio"
                    >
                      Sin ingresos en esta opción.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="rf-total">
              <span class="rf-total__label">Total Ingresos</span>
              <span class="rf-total__parte">{{ formato(totalIngresos.monto) }}</span>
              <span class="rf-total__parte">{{ formato(totalIngresos.igv) }}</span>
              <span class="rf-total__final">{{ formato(totalIngresos.total) }}</span>
            </div>
          </template>

          <!-- COSTOS -->
          <template v-else-if="detalle === 'costos'">
            <div class="rf-tabla">
              <table>
                <thead>
                  <tr>
                    <th>Proveedor / Concepto</th>
                    <th class="num">
                      Monto
                    </th>
                    <th class="num">
                      {{ nombreImpuesto }}
                    </th>
                    <th class="num">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody
                  v-for="grupo in costosPorProveedor"
                  :key="grupo.proveedor"
                >
                  <tr class="rf-tabla__grupo">
                    <td colspan="3">
                      {{ grupo.proveedor }}
                    </td>
                    <td class="num">
                      {{ fila(grupo.total) }}
                    </td>
                  </tr>
                  <tr
                    v-for="(linea, i) in grupo.conceptos"
                    :key="i"
                  >
                    <td class="rf-tabla__concepto">
                      {{ linea.concepto }}
                    </td>
                    <td class="num">
                      {{ fila(linea.monto) }}
                    </td>
                    <td class="num">
                      {{ fila(linea.igv) }}
                    </td>
                    <td class="num">
                      {{ fila(linea.total) }}
                    </td>
                  </tr>
                </tbody>
                <tbody v-if="!costosPorProveedor.length">
                  <tr>
                    <td
                      colspan="4"
                      class="rf-tabla__vacio"
                    >
                      Sin costos en esta opción.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="rf-total">
              <span class="rf-total__label">Total Costos</span>
              <span class="rf-total__parte">{{ formato(totalCostos.monto) }}</span>
              <span class="rf-total__parte">{{ formato(totalCostos.igv) }}</span>
              <span class="rf-total__final">{{ formato(totalCostos.total) }}</span>
            </div>
          </template>

          <!-- IMPUESTOS -->
          <template v-else-if="detalle === 'impuestos'">
            <div class="rf-tabla">
              <table>
                <thead>
                  <tr>
                    <th class="rf-tabla__n">
                      #
                    </th>
                    <th>Descripción</th>
                    <th class="num">
                      Porcentaje
                    </th>
                    <th class="num">
                      Monto (USD)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(item, i) in impuestos"
                    :key="item.codigo"
                    :class="{ 'rf-tabla__base': item.base }"
                  >
                    <td class="rf-tabla__n">
                      {{ i + 1 }}
                    </td>
                    <td>
                      {{ item.descripcion }}
                      <div
                        v-if="item.codigo === '04'"
                        class="rf-tabla__nota"
                      >
                        Monto para cálculo de impuestos
                      </div>
                    </td>
                    <td class="num">
                      {{ item.porcentaje }}
                    </td>
                    <td class="num">
                      {{ fila(item.monto) }}
                    </td>
                  </tr>
                  <tr v-if="!impuestos.length">
                    <td
                      colspan="4"
                      class="rf-tabla__vacio"
                    >
                      Sin impuestos en esta opción.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="rf-total rf-total--simple">
              <span class="rf-total__label">Total de Impuestos</span>
              <span class="rf-total__final">{{ formato(totalImpuestos) }}</span>
            </div>
          </template>
        </v-card-text>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.rf {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 14px;
}
.rf-card {
  display: flex;
  align-items: stretch;
  padding: 14px 16px;
  text-align: left;
  border: 1px solid;
  border-radius: 12px;
  cursor: pointer;
  transition: box-shadow 0.15s, transform 0.15s;
}
.rf-card:hover,
.rf-card:focus-visible {
  box-shadow: 0 6px 18px rgba(18, 48, 107, 0.14);
  transform: translateY(-1px);
  outline: none;
}
.rf-card--ingresos {
  color: #1b5e20;
  background: #eef8ee;
  border-color: #b7dfb9;
}
.rf-card--costos {
  color: #0d3c7a;
  background: #eef5fd;
  border-color: #b9d3f2;
}
.rf-card--impuestos {
  color: #4a2c8a;
  background: #f4f0fc;
  border-color: #d6c9f2;
}
.rf-card__main {
  flex: 1;
  min-width: 0;
}
.rf-card__titulo {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 17px;
  font-weight: 700;
  color: #1f2a44;
}
.rf-card__label {
  margin-top: 4px;
  font-size: 13px;
  color: #5b6577;
  text-align: center;
}
.rf-card__total {
  display: flex;
  justify-content: center;
  font-size: 24px;
  font-weight: 800;
}
.rf-card__ver {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding-left: 14px;
  margin-left: 14px;
  font-size: 13px;
  font-weight: 600;
  color: #1f73e8;
  border-left: 1px solid rgba(0, 0, 0, 0.12);
}
.rf-dlg__head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid #e3e8f0;
}
.rf-dlg--impuestos .rf-dlg__head {
  background: linear-gradient(90deg, #e8f0ff, #ffffff);
}
.rf-dlg__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  color: #2e7d32;
  background: #e5f4e6;
}
.rf-dlg--costos .rf-dlg__icon {
  color: #1565c0;
  background: #e3eefc;
}
.rf-dlg--impuestos .rf-dlg__icon {
  color: #ffffff;
  background: #1f73e8;
}
.rf-dlg__title {
  font-size: 22px;
  font-weight: 800;
  color: #12306b;
}
.rf-dlg__body {
  padding: 16px !important;
}
.rf-dlg__vacio {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 32px 0;
  color: #5b6577;
}
.rf-tabla {
  overflow-x: auto;
  border: 1px solid #e3e8f0;
  border-radius: 10px;
}
.rf-tabla table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}
.rf-tabla th {
  padding: 10px 12px;
  text-align: left;
  font-weight: 700;
  color: #1f2a44;
  background: #eef2f8;
  white-space: nowrap;
}
.rf-tabla td {
  padding: 9px 12px;
  border-top: 1px solid #edf0f5;
}
.rf-tabla .num {
  text-align: right;
  white-space: nowrap;
}
.rf-tabla__grupo td {
  font-weight: 700;
  color: #12306b;
  background: #eaf2ff;
}
.rf-tabla__concepto {
  padding-left: 28px !important;
}
.rf-tabla__base td {
  background: #fff8db;
}
.rf-tabla__n {
  width: 44px;
}
.rf-tabla__nota {
  font-size: 12px;
  font-style: italic;
  color: #1f4fd8;
}
.rf-tabla__vacio {
  padding: 20px !important;
  text-align: center;
  color: #5b6577;
}
.rf-total {
  display: grid;
  grid-template-columns: 1fr auto auto auto;
  align-items: center;
  gap: 18px;
  margin-top: 14px;
  padding: 10px 10px 10px 18px;
  border-radius: 10px;
  background: #e6f4e7;
}
.rf-dlg--costos .rf-total {
  background: #e3eefc;
}
.rf-dlg--impuestos .rf-total {
  background: #e3ebfa;
}
.rf-total--simple {
  grid-template-columns: 1fr auto;
}
.rf-total__label {
  font-size: 17px;
  font-weight: 800;
  color: #1f2a44;
}
.rf-total__parte {
  font-weight: 700;
  color: #1b5e20;
}
.rf-dlg--costos .rf-total__parte {
  color: #0d3c7a;
}
.rf-total__final {
  padding: 8px 16px;
  font-size: 18px;
  font-weight: 800;
  color: #ffffff;
  border-radius: 8px;
  background: #1b5e20;
}
.rf-dlg--costos .rf-total__final {
  background: #1565c0;
}
.rf-dlg--impuestos .rf-total__final {
  background: #12306b;
}
@media (max-width: 600px) {
  .rf-total {
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .rf-total__label {
    grid-column: 1 / -1;
  }
}
</style>
