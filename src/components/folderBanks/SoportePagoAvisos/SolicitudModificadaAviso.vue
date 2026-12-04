<script setup lang="ts">
import { computed, ref } from "vue";
import { abrirArchivo } from "@/composables/useVisorArchivo";
import SolicitudPagoVerDialog from "@/components/folderBilling/SolicitudPagoVerDialog.vue";
import SolicitudCobroVerDialog from "@/components/folderBilling/SolicitudCobroVerDialog.vue";
import { fechaCorta, type SoportePagoAviso } from "./soportePagoAviso";

// Aviso a quien RECHAZÓ una solicitud: la editaron en "Pagos hechos" (se cambió un documento) y volvió a Solicitado.
// MODIFICADA_CLIENTE es la solicitud de cobro (pago del cliente); las demás, la solicitud de pago al proveedor.
const props = defineProps<{ aviso: SoportePagoAviso; pendientes: number }>();
const emit = defineEmits<{ cerrar: [] }>();

const DOCUMENTOS: Record<string, string> = {
  MODIFICADA_CLIENTE: "Pago del cliente",
  MODIFICADA_PAGO: "Pago al proveedor",
  MODIFICADA_FACTURA: "Factura del proveedor",
  MODIFICADA_BANCOS: "Datos bancarios",
};
const esCobro = computed(() => props.aviso.tipo === "MODIFICADA_CLIENTE");
const filas = computed(() => [
  { label: "Expediente", valor: props.aviso.expediente || "—" },
  { label: "Proveedor", valor: props.aviso.proveedor || "—" },
  { label: "Cliente", valor: props.aviso.cliente || "—" },
  { label: "Documento modificado", valor: DOCUMENTOS[props.aviso.tipo] ?? "Documento" },
]);
const verPago = ref(false);
const verCobro = ref(false);
function verSolicitud() {
  if (esCobro.value) verCobro.value = true;
  else verPago.value = true;
}
</script>

<template>
  <article
    class="smo"
    role="alertdialog"
    aria-labelledby="smo-titulo"
  >
    <header class="smo__head">
      <span
        class="smo__icon"
        aria-hidden="true"
      >
        <v-icon size="40">mdi-file-document-edit-outline</v-icon>
      </span>
      <span class="smo__sep" />
      <h2
        id="smo-titulo"
        class="smo__titulo"
      >
        Solicitud de {{ esCobro ? "Cobro" : "Pago" }} <span class="smo__marca">Modificada</span>
      </h2>
      <span
        v-if="pendientes > 1"
        class="smo__contador"
        :title="`${pendientes} avisos pendientes`"
      >1 / {{ pendientes }}</span>
      <v-btn
        icon="mdi-close"
        variant="tonal"
        aria-label="Cerrar aviso"
        class="smo__cerrar"
        @click="emit('cerrar')"
      />
    </header>

    <div class="smo__body">
      <p class="smo__mensaje">
        La solicitud que rechazaste
        <strong v-if="aviso.codigo_cobro || aviso.solicitud_id">({{ esCobro ? aviso.codigo_cobro : `N° ${aviso.solicitud_id}` }})</strong>
        fue corregida y volvió a <strong>Solicitado</strong>. Revísala de nuevo.
      </p>
      <dl class="smo__tabla">
        <div
          v-for="fila in filas"
          :key="fila.label"
          class="smo__fila"
        >
          <dt>{{ fila.label }}</dt>
          <dd>{{ fila.valor }}</dd>
        </div>
        <div class="smo__fila">
          <dt>Solicitado por</dt>
          <dd>
            <v-icon
              size="22"
              color="primary"
            >
              mdi-account-outline
            </v-icon>
            {{ aviso.usuario || "—" }}
            <small class="smo__fecha">· {{ fechaCorta(aviso.created_at) }}</small>
          </dd>
        </div>
      </dl>
    </div>

    <footer class="smo__pie">
      <v-btn
        variant="outlined"
        size="large"
        prepend-icon="mdi-file-eye-outline"
        class="smo__btn smo__btn--doc"
        :disabled="!aviso.soporte_path"
        :title="aviso.soporte_path ? 'Ver el documento nuevo' : 'El documento ya no está disponible'"
        @click="aviso.soporte_path && abrirArchivo(aviso.soporte_path)"
      >
        Ver documento
      </v-btn>
      <v-btn
        color="primary"
        variant="flat"
        size="large"
        prepend-icon="mdi-file-document-outline"
        class="smo__btn"
        :disabled="esCobro ? !aviso.codigo_cobro : !aviso.solicitud_id"
        @click="verSolicitud"
      >
        Ver solicitud de {{ esCobro ? "cobro" : "pago" }}
      </v-btn>
    </footer>

    <SolicitudPagoVerDialog
      v-if="!esCobro"
      v-model="verPago"
      :id-solicitud="aviso.solicitud_id"
    />
    <SolicitudCobroVerDialog
      v-else
      v-model="verCobro"
      :codigo="aviso.codigo_cobro ?? null"
    />
  </article>
</template>

<style scoped>
.smo {
  overflow: hidden;
  background: #ffffff;
  border-radius: 22px;
  box-shadow: 0 24px 60px rgba(18, 48, 107, 0.28);
}
.smo__head {
  display: flex;
  align-items: center;
  gap: 16px;
  margin: 8px 8px 0;
  padding: 18px 20px;
  background: linear-gradient(90deg, #dbe9ff, #eef5ff);
  border-radius: 18px;
}
.smo__icon {
  display: inline-flex;
  color: #1f73e8;
}
.smo__sep {
  align-self: stretch;
  width: 2px;
  background: #1f73e8;
  opacity: 0.6;
}
.smo__titulo {
  flex: 1;
  margin: 0;
  font-size: 26px;
  font-weight: 800;
  line-height: 1.2;
  color: #0f1f3d;
}
.smo__marca {
  color: #1f73e8;
  text-decoration: underline;
  text-decoration-thickness: 3px;
  text-underline-offset: 6px;
}
.smo__contador {
  padding: 2px 10px;
  font-size: 13px;
  font-weight: 700;
  color: #1a4fb4;
  background: #ffffff;
  border-radius: 999px;
}
.smo__cerrar {
  color: #0f1f3d !important;
  background: #c9dcf7 !important;
}
.smo__body {
  padding: 18px 26px 6px;
}
.smo__mensaje {
  margin: 0 0 14px;
  font-size: 14px;
  color: #3b4559;
}
.smo__tabla {
  overflow: hidden;
  margin: 0;
  border: 1px solid #d3e2f7;
  border-radius: 14px;
}
.smo__fila {
  display: grid;
  grid-template-columns: minmax(150px, 42%) 1fr;
}
.smo__fila + .smo__fila {
  border-top: 1px solid #d3e2f7;
}
.smo__fila dt {
  padding: 12px 18px;
  font-weight: 800;
  color: #0f1f3d;
  background: #e5effd;
}
.smo__fila dd {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 12px 18px;
  overflow-wrap: anywhere;
  color: #1f2a44;
  background: #f7faff;
}
.smo__fecha {
  color: #5b6577;
}
.smo__pie {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  margin-top: 16px;
  padding: 18px 26px 24px;
  border-top: 1px solid #e3ecf8;
}
.smo__btn {
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
}
.smo__btn--doc {
  color: #3b4559 !important;
  background: #f4f6fa;
  border-color: #c9d3e3 !important;
}
@media (max-width: 600px) {
  .smo__titulo {
    font-size: 20px;
  }
  .smo__body {
    padding: 14px 14px 4px;
  }
  .smo__fila {
    grid-template-columns: 1fr;
  }
  .smo__fila dt {
    padding-bottom: 4px;
  }
  .smo__pie {
    grid-template-columns: 1fr;
    padding: 14px;
  }
}
</style>
