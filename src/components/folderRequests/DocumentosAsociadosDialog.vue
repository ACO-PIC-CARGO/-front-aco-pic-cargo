<script setup lang="ts">
// "Ver Detalle" de una solicitud de pago / cobro de los Reportes de Cuentas Administrativas con varios documentos:
// modal "Documentos Asociados" (mismo estilo que "Expedientes Asociados"). Solo lectura.
import { computed, ref, watch } from "vue";
import { useDisplay } from "vuetify";
import { request } from "@/utils/request";
import { shortDate } from "@/utils/dates";
import { abrirDocumentoAdmin } from "@/utils/abrirOrigenSolicitud";
import type { DocumentoAdminSolicitud, TipoSolicitudReporte } from "@/types/solicitudReporte";

// pago: id de la solicitud; cobro: su código (SC-...)
const props = defineProps<{ tipo?: TipoSolicitudReporte; idSolicitud: number | null; codigo?: string | null }>();
const esPago = computed(() => props.tipo !== "cobro");
const abierto = defineModel<boolean>({ default: false });
const { smAndDown } = useDisplay();

const cargando = ref(false);
const error = ref("");
const entidad = ref("");
const documentos = ref<DocumentoAdminSolicitud[]>([]);

const moneda = computed(() => documentos.value[0]?.moneda ?? "");
const formato = (v: number | string | null | undefined) =>
  `${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${moneda.value}`.trim();
const totales = computed(() => ({
  inicial: documentos.value.reduce((acc, d) => acc + Number(d.monto_inicial || 0), 0),
  pagar: documentos.value.reduce((acc, d) => acc + Number(d.monto || 0), 0),
}));

watch(abierto, async (visible) => {
  if (!visible || (esPago.value ? !props.idSolicitud : !props.codigo)) return;
  cargando.value = true;
  error.value = "";
  documentos.value = [];
  try {
    const response = await request<{ proveedor?: string; cliente?: string; documentos: DocumentoAdminSolicitud[] | null }>({
      method: "get",
      url: esPago.value
        ? `${import.meta.env.VITE_URL_MAIN}solicitud_pago_ver/${props.idSolicitud}`
        : `${import.meta.env.VITE_URL_MAIN}solicitud_cobro_ver/${encodeURIComponent(props.codigo ?? "")}`,
    });
    const fila = response.estadoflag ? response.data[0] : null;
    if (!fila) {
      error.value = response.mensaje || "No se pudo cargar la solicitud.";
      return;
    }
    entidad.value = (esPago.value ? fila.proveedor : fila.cliente) ?? "";
    documentos.value = fila.documentos ?? [];
  } finally {
    cargando.value = false;
  }
});
</script>

<template>
  <v-dialog
    v-model="abierto"
    :max-width="smAndDown ? undefined : 980"
    :fullscreen="smAndDown"
    scrollable
  >
    <v-card class="docas">
      <div class="docas__head">
        <v-icon size="22">
          mdi-file-document-multiple
        </v-icon>
        <span class="docas__titulo">Documentos Asociados</span>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          color="white"
          aria-label="Cerrar"
          @click="abierto = false"
        />
      </div>

      <v-card-text class="docas__body">
        <v-progress-linear
          v-if="cargando"
          indeterminate
          color="primary"
          class="mb-3"
        />
        <v-alert
          v-if="error"
          type="warning"
          variant="tonal"
          density="compact"
        >
          {{ error }}
        </v-alert>

        <template v-else-if="!cargando">
          <div class="docas__info">
            <span><b>{{ esPago ? "Proveedor" : "Cliente" }}:</b> {{ entidad }}</span>
            <span><b>Solicitud {{ esPago ? `N° ${idSolicitud}` : codigo }}</b> · Administrativa</span>
          </div>

          <div
            class="docas__tabla"
            role="table"
            aria-label="Documentos administrativos de la solicitud"
          >
            <div
              class="docas__fila docas__fila--head"
              role="row"
            >
              <span role="columnheader">Documento</span>
              <span role="columnheader">Fecha</span>
              <span
                role="columnheader"
                class="docas__num"
              >Monto Inicial</span>
              <span
                role="columnheader"
                class="docas__num"
              >{{ esPago ? "Monto a Pagar" : "Monto a Cobrar" }}</span>
              <span role="columnheader">Comentario</span>
            </div>
            <div
              v-for="d in documentos"
              :key="d.id_admininvoice"
              class="docas__fila"
              role="row"
            >
              <span
                role="cell"
                data-label="Documento"
                class="docas__doc"
              >
                <b>{{ d.documento }}</b>
                <v-btn
                  icon="mdi-eye-outline"
                  variant="text"
                  size="small"
                  color="primary"
                  :title="esPago ? 'Ver la cuenta por pagar en otra pestaña' : 'Ver la cuenta por cobrar en otra pestaña'"
                  :aria-label="esPago ? 'Ver la cuenta por pagar en otra pestaña' : 'Ver la cuenta por cobrar en otra pestaña'"
                  data-modo-ver="permitido"
                  @click="abrirDocumentoAdmin(esPago ? 'pago' : 'cobro', d.id_admininvoice)"
                />
              </span>
              <span
                role="cell"
                data-label="Fecha"
              >{{ d.fecha ? shortDate(d.fecha) : "—" }}</span>
              <span
                role="cell"
                data-label="Monto Inicial"
                class="docas__num"
              >{{ formato(d.monto_inicial) }}</span>
              <span
                role="cell"
                data-label="Monto a Pagar"
                class="docas__num docas__pagar"
              >{{ formato(d.monto) }}</span>
              <span
                role="cell"
                data-label="Comentario"
                class="docas__coment"
              >{{ d.comentario || "—" }}</span>
            </div>
            <div
              class="docas__fila docas__fila--total"
              role="row"
            >
              <span
                role="cell"
                data-label="Total"
              ><b>Total ({{ documentos.length }})</b></span>
              <span role="cell" />
              <span
                role="cell"
                data-label="Monto Inicial"
                class="docas__num"
              >{{ formato(totales.inicial) }}</span>
              <span
                role="cell"
                data-label="Monto a Pagar"
                class="docas__num docas__pagar"
              >{{ formato(totales.pagar) }}</span>
              <span role="cell" />
            </div>
          </div>
        </template>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.docas {
  overflow: hidden;
  border-radius: 14px !important;
  color: #0a1f44;
}
.docas__head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px 10px 18px;
  background: #0a2f6b;
  color: #fff;
}
.docas__titulo {
  flex: 1;
  font-size: 1.05rem;
  font-weight: 700;
}
.docas__body {
  padding: 16px !important;
}
.docas__info {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 16px;
  margin-bottom: 12px;
  padding: 10px 14px;
  border-radius: 10px;
  background: #eef4ff;
}
/* documento y el ojo a la derecha */
.docas__doc {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.docas__tabla {
  overflow: hidden;
  border: 1px solid #dbe5f5;
  border-radius: 10px;
}
.docas__fila {
  display: grid;
  grid-template-columns: 1.4fr 0.8fr 1fr 1fr 1.6fr;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid #e8eef8;
}
.docas__fila--head {
  background: #e8f0fd;
  font-weight: 700;
  font-size: 0.85rem;
}
.docas__fila--total {
  border-bottom: 0;
  background: #f6f9ff;
  font-weight: 700;
}
.docas__num {
  text-align: right;
  white-space: nowrap;
}
.docas__pagar {
  color: #14632d;
  font-weight: 700;
}
.docas__coment {
  white-space: pre-line;
  word-break: break-word;
}
/* celular: cada documento en tarjeta con su etiqueta */
@media (max-width: 959px) {
  .docas__fila--head {
    display: none;
  }
  .docas__fila {
    grid-template-columns: 1fr;
    gap: 4px;
  }
  .docas__fila [role="cell"]::before {
    content: attr(data-label);
    display: block;
    font-size: 0.75rem;
    font-weight: 700;
    color: #5b6b86;
  }
  .docas__fila [role="cell"]:empty {
    display: none;
  }
  .docas__num {
    text-align: left;
  }
}
</style>
