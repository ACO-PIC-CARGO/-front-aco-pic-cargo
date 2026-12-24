<script setup lang="ts">
// Celda "Expediente" de una solicitud: si viene del Reporte de Cuentas por Pagar / por Cobrar con más de un
// expediente muestra "Varios" + "Ver Detalle" (modal Expedientes Asociados); si no, el contenido de siempre (slot).
import { computed, ref } from "vue";
import { tieneVariosExpedientes } from "@/utils/solicitudVista";
import { abrirAdministrativaDeSolicitud, abrirExpediente } from "@/utils/abrirOrigenSolicitud";
import ExpedientesAsociadosDialog from "./ExpedientesAsociadosDialog.vue";
import DocumentosAsociadosDialog from "./DocumentosAsociadosDialog.vue";
import type { TipoSolicitudReporte } from "@/types/solicitudReporte";

const props = defineProps<{
  tipo: TipoSolicitudReporte;
  solicitud: {
    id?: number | null;
    codigo?: string | null;
    id_master?: number | null;
    expediente?: string | null;
    correlativo?: string | null;
    multiexpedienteflag?: boolean | null;
    /** Control de Gastos: expedientes de la solicitud del reporte separados por coma */
    expedientes_solicitud?: string | null;
    /** Reporte de CxP Administrativas: los documentos van en "correlativo" separados por coma */
    administrativaflag?: boolean | null;
  };
  /** solo el botón "Ver Detalle" (tarjetas de Control de Gastos, que no muestran el expediente) */
  soloBoton?: boolean;
  /** ojo a la derecha: abre el expediente (o la CxP / CxC si es administrativa) en otra pestaña */
  ojo?: boolean;
}>();
/** se quitó un expediente de la solicitud desde "Ver Detalle": recargar el listado */
const emit = defineEmits<{ actualizado: [] }>();

/** más de un expediente (o correlativo): la bandeja los manda separados por coma */
// administrativa con más de un documento: "Varios" + Ver Detalle (Documentos Asociados)
// (la bandeja de cobros no trae la marca: la vista pone "ADMINISTRATIVA" como expediente)
const esAdministrativa = computed(() => !!props.solicitud.administrativaflag || props.solicitud.expediente === "ADMINISTRATIVA");
const variosDocumentos = computed(() => esAdministrativa.value && `${props.solicitud.correlativo ?? ""}`.includes(","));
const varios = computed(() => variosDocumentos.value || tieneVariosExpedientes(props.solicitud));
const abierto = ref(false);
const puedeAbrir = computed(() => esAdministrativa.value || Number(props.solicitud.id_master) > 0);
const tituloOjo = computed(() => esAdministrativa.value
  ? (props.tipo === "cobro" ? "Ver la cuenta por cobrar en otra pestaña" : "Ver la cuenta por pagar en otra pestaña")
  : "Ver el expediente en otra pestaña");
function abrirOrigen() {
  if (esAdministrativa.value) void abrirAdministrativaDeSolicitud(props.tipo, props.solicitud.id, props.solicitud.codigo);
  else abrirExpediente(props.solicitud.id_master);
}
</script>

<template>
  <span
    v-if="varios"
    class="expvarios"
  >
    <slot
      v-if="!soloBoton"
      name="varios"
    />
    <b
      v-if="!soloBoton"
      class="expvarios__texto"
    >Varios</b>
    <v-btn
      size="small"
      variant="flat"
      color="primary"
      prepend-icon="mdi-eye-outline"
      class="expvarios__btn"
      data-modo-ver="permitido"
      @click.stop="abierto = true"
    >
      Ver Detalle
    </v-btn>
    <DocumentosAsociadosDialog
      v-if="variosDocumentos"
      v-model="abierto"
      :tipo="tipo"
      :id-solicitud="solicitud.id ?? null"
      :codigo="solicitud.codigo ?? null"
    />
    <ExpedientesAsociadosDialog
      v-else
      v-model="abierto"
      :tipo="tipo"
      :id-solicitud="solicitud.id ?? null"
      :codigo="solicitud.codigo ?? null"
      @actualizado="emit('actualizado')"
    />
  </span>
  <span
    v-else-if="ojo && puedeAbrir"
    class="expvarios__conojo"
  >
    <span class="expvarios__contenido"><slot /></span>
    <v-btn
      icon="mdi-eye-outline"
      variant="text"
      size="small"
      color="primary"
      :title="tituloOjo"
      :aria-label="tituloOjo"
      data-modo-ver="permitido"
      @click.stop="abrirOrigen"
    />
  </span>
  <slot v-else />
</template>

<style scoped>
.expvarios {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
/* contenido de la celda y el ojo a la derecha */
.expvarios__conojo {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  max-width: 100%;
}
/* un código largo baja de línea; el ojo nunca se encoge ni queda tapado */
.expvarios__contenido {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  min-width: 0;
  overflow-wrap: anywhere;
}
.expvarios__conojo > :deep(.v-btn) {
  flex-shrink: 0;
}
.expvarios__texto {
  color: #0a1f44;
}
/* botón visible: sólido, texto legible y sin cortarse en la celda */
.expvarios__btn {
  min-width: 118px;
  font-size: 0.8125rem;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: none;
  white-space: nowrap;
}
</style>
