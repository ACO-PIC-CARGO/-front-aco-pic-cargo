<script setup lang="ts">
import { ref, watch } from "vue";
import { useRouter } from "vue-router";
import Swal from "sweetalert2";
import http from "@/api/http";
import type { ApiResponse } from "@/types/api";
import MasterGestionPendienteModal from "./MasterGestionPendienteModal.vue";
import type { AvisoExpedienteDatos } from "@/components/folderBanks/SoportePagoAvisos/soportePagoAviso";
import { quoteRouteOf } from "@/utils/trafficSend";

// Header del master: gestión confirmada ("Ya lo estoy gestionando" del aviso de expediente) con fecha y usuario,
// o el aviso de que aún nadie la confirmó. Sin gestión: al entrar se pide confirmar "Ya lo estoy gestionando".
const props = defineProps<{ masterId: number | string }>();

interface GestionMaster {
  gestion_confirmada: boolean;
  gestion_fecha: string | null;
  gestion_usuario: string | null;
  datos?: AvisoExpedienteDatos | null;
}
interface GestionConfirmada extends GestionMaster { yagestionadoflag: boolean }

const router = useRouter();
const url = () => `${import.meta.env.VITE_URL_MAIN}master_gestion/${props.masterId}`;
const cargando = ref(true);
const gestion = ref<GestionMaster | null>(null);
const avisoAbierto = ref(false);
const confirmando = ref(false);

async function cargar() {
  cargando.value = true;
  avisoAbierto.value = false;
  try {
    const { data } = await http<ApiResponse<GestionMaster[]>>({ method: "get", url: url() });
    gestion.value = data.estadoflag ? data.data[0] ?? null : null;
  } catch {
    gestion.value = null;
  } finally {
    cargando.value = false;
  }
  avisoAbierto.value = !!gestion.value && !gestion.value.gestion_confirmada;
}

async function confirmarGestion() {
  if (confirmando.value) return;
  confirmando.value = true;
  try {
    const { data } = await http<ApiResponse<GestionConfirmada[]>>({ method: "put", url: url() });
    const confirmada = data.data?.[0];
    if (!data.estadoflag || !confirmada) {
      void Swal.fire({ icon: "warning", title: "No se pudo confirmar", text: data.mensaje || "Intenta de nuevo." });
      return;
    }
    avisoAbierto.value = false;
    gestion.value = { ...confirmada, datos: null };
    if (confirmada.yagestionadoflag) {
      void Swal.fire({ icon: "info", title: "Ya tiene gestión", text: data.mensaje });
    }
  } catch {
    void Swal.fire({ icon: "error", title: "No se pudo confirmar", text: "Revisa tu conexión e intenta de nuevo." });
  } finally {
    confirmando.value = false;
  }
}

// "Ver instructivo": la cotización en otra pestaña; el aviso sigue abierto hasta que se decida
function verInstructivo() {
  const datos = gestion.value?.datos;
  if (!datos?.id_quote) return;
  const destino = router.resolve(quoteRouteOf({ quote_kind: datos.quote_kind ?? "PRICING", id_quote: datos.id_quote }, 5));
  window.open(destino.href, "_blank", "noopener");
}

watch(() => props.masterId, () => void cargar(), { immediate: true });
</script>

<template>
  <div
    v-if="cargando"
    class="mgb mgb--cargando"
  >
    <v-progress-circular
      indeterminate
      size="20"
      width="2"
      color="primary"
    />
    Revisando la gestión del expediente...
  </div>
  <div
    v-else-if="gestion?.gestion_confirmada"
    class="mgb mgb--ok"
    role="status"
  >
    <!-- ancho: una fila (estado | fecha | usuario); angosto: estado arriba y fecha | usuario debajo -->
    <div class="mgb__grid">
      <span class="mgb__estado">
        <span class="mgb__icono mgb__icono--chico"><v-icon size="24">mdi-check-bold</v-icon></span>
        <strong class="mgb__titulo mgb__titulo--chico">Gestión Confirmada</strong>
      </span>
      <span class="mgb__celda mgb__celda--fecha">
        <v-icon size="24">mdi-calendar-month-outline</v-icon>
        {{ gestion.gestion_fecha }}
      </span>
      <span class="mgb__celda mgb__celda--usuario">
        <v-icon size="24">mdi-account-outline</v-icon>
        <span class="mgb__usuario">{{ gestion.gestion_usuario || "—" }}</span>
      </span>
    </div>
  </div>
  <div
    v-else-if="gestion"
    class="mgb mgb--pendiente"
    role="status"
  >
    <span class="mgb__icono"><v-icon size="30">mdi-exclamation-thick</v-icon></span>
    <strong class="mgb__titulo">Sin gestión confirmada</strong>
    <span class="mgb__nota">Si tú llevas este expediente, confírmalo para que el equipo sepa quién es el responsable.</span>
    <v-btn
      variant="flat"
      color="error"
      prepend-icon="mdi-check-circle-outline"
      class="mgb__btn"
      @click="avisoAbierto = true"
    >
      Confirmar gestión
    </v-btn>
  </div>

  <!-- al entrar sin gestión confirmada: pide confirmar quién lo gestiona -->
  <v-dialog
    v-model="avisoAbierto"
    persistent
    max-width="640"
  >
    <MasterGestionPendienteModal
      :datos="gestion?.datos"
      :confirmando="confirmando"
      @cerrar="avisoAbierto = false"
      @instructivo="verInstructivo"
      @gestionando="confirmarGestion"
    />
  </v-dialog>
</template>

<style scoped>
.mgb {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  margin-bottom: 14px;
  padding: 10px 18px;
  border-radius: 14px;
}
.mgb--cargando {
  gap: 10px;
  font-size: 14px;
  color: #5b6577;
  background: #f4f6fa;
}
.mgb--ok {
  display: block;
  container-type: inline-size;
  padding: 10px 14px;
  color: #1d7a3a;
  background: #e3f7e6;
  border: 2px solid #9fdcaa;
}
.mgb__grid {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  row-gap: 10px;
}
.mgb__estado {
  display: inline-flex;
  grid-column: 1 / -1;
  align-items: center;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 2px solid rgba(29, 122, 58, 0.25);
}
.mgb__icono--chico {
  width: 38px;
  height: 38px;
}
.mgb__titulo--chico {
  font-size: 19px;
  line-height: 1.15;
}
.mgb__celda {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 0 14px;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.25;
  color: #1f2a44;
}
.mgb__celda .v-icon {
  flex: none;
  color: #12306b;
}
.mgb__celda--fecha {
  padding-left: 2px;
  white-space: nowrap;
}
.mgb__celda--usuario {
  border-left: 2px solid rgba(29, 122, 58, 0.3);
}
.mgb__usuario {
  overflow-wrap: break-word;
}
/* con espacio: todo en una fila */
@container (min-width: 640px) {
  .mgb__grid {
    grid-template-columns: auto auto minmax(160px, 1fr);
  }
  .mgb__estado {
    grid-column: auto;
    padding: 0 14px 0 0;
    border-bottom: 0;
  }
  .mgb__celda--fecha {
    padding-left: 14px;
    border-left: 2px solid rgba(29, 122, 58, 0.3);
  }
}
.mgb--pendiente {
  color: #b3261e;
  background: #fdeceb;
  border: 2px solid #f3b4ae;
}
.mgb__icono {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  color: #ffffff;
  border-radius: 50%;
}
.mgb--ok .mgb__icono {
  background: #2e9e4f;
}
.mgb--pendiente .mgb__icono {
  background: #d93025;
}
.mgb__titulo {
  font-size: 20px;
  font-weight: 800;
  line-height: 1.15;
}
.mgb__sep {
  align-self: stretch;
  width: 2px;
  background: currentColor;
  opacity: 0.3;
}
.mgb__dato {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 17px;
  font-weight: 700;
  color: #1f2a44;
}
.mgb__dato .v-icon {
  color: #12306b;
}
.mgb__nota {
  flex: 1;
  min-width: 200px;
  font-size: 14px;
  color: #5b3a38;
}
.mgb__btn {
  font-weight: 700;
  letter-spacing: 0;
  text-transform: none;
}
@media (max-width: 600px) {
  .mgb__sep {
    display: none;
  }
  .mgb__titulo {
    font-size: 17px;
  }
  .mgb__dato {
    font-size: 15px;
  }
}
</style>
