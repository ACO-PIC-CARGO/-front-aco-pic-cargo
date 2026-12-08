<script setup lang="ts">
import { ref, watch } from "vue";
import http from "@/api/http";
import type { ApiResponse } from "@/types/api";

// Header del master: gestión confirmada ("Ya lo estoy gestionando" del aviso de expediente) con fecha y usuario,
// o el aviso de que aún nadie la confirmó.
const props = defineProps<{ masterId: number | string }>();

interface GestionMaster { gestion_confirmada: boolean; gestion_fecha: string | null; gestion_usuario: string | null }

const cargando = ref(true);
const gestion = ref<GestionMaster | null>(null);

async function cargar() {
  cargando.value = true;
  try {
    const { data } = await http<ApiResponse<GestionMaster[]>>({
      method: "get",
      url: `${import.meta.env.VITE_URL_MAIN}master_gestion/${props.masterId}`,
    });
    gestion.value = data.estadoflag ? data.data[0] ?? null : null;
  } catch {
    gestion.value = null;
  } finally {
    cargando.value = false;
  }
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
    <span class="mgb__icono"><v-icon size="30">mdi-check-bold</v-icon></span>
    <strong class="mgb__titulo">Gestión Confirmada</strong>
    <span class="mgb__sep" />
    <span class="mgb__dato">
      <v-icon size="28">mdi-calendar-month-outline</v-icon>
      {{ gestion.gestion_fecha }}
    </span>
    <span class="mgb__sep" />
    <span class="mgb__dato">
      <v-icon size="28">mdi-account-outline</v-icon>
      {{ gestion.gestion_usuario || "—" }}
    </span>
  </div>
  <div
    v-else-if="gestion"
    class="mgb mgb--pendiente"
    role="status"
  >
    <span class="mgb__icono"><v-icon size="30">mdi-exclamation-thick</v-icon></span>
    <strong class="mgb__titulo">Sin gestión confirmada</strong>
    <span class="mgb__nota">Se confirma con «Ya lo estoy gestionando» del aviso de expediente nuevo.</span>
  </div>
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
  color: #1d7a3a;
  background: #e3f7e6;
  border: 2px solid #9fdcaa;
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
  font-size: 14px;
  color: #5b3a38;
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
