<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from "vue";
import http from "@/api/http";
import type { ApiResponse } from "@/types/api";
import { useAppStore } from "@/stores/app";
import { useMastersStore } from "@/stores/masters";
import FormatFecha from "../comun/FormatFecha.vue";

const appStore = useAppStore();
const mastersStore = useMastersStore();
const frmFiltro = useTemplateRef("frmFiltro");

// Gestión confirmada ("Ya lo estoy gestionando" del aviso de expediente nuevo)
const OPCIONES_GESTION = [
  { title: "Todas", value: null },
  { title: "Sin gestión confirmada", value: "SIN" },
  { title: "Con gestión confirmada", value: "CON" },
];
interface Gestor { id_user: number; nombre: string; cantidad: number }
const gestores = ref<{ value: number; title: string; subtitle: string }[]>([]);
const cargandoGestores = ref(false);
onMounted(async () => {
  cargandoGestores.value = true;
  try {
    const { data } = await http<ApiResponse<Gestor[]>>({ method: "get", url: `${import.meta.env.VITE_URL_MAIN}master_gestores` });
    gestores.value = data.estadoflag
      ? data.data.map((g) => ({ value: g.id_user, title: g.nombre, subtitle: g.cantidad === 1 ? "1 expediente" : `${g.cantidad} expedientes` }))
      : [];
  } catch {
    gestores.value = [];
  } finally {
    cargandoGestores.value = false;
  }
});
const subtituloGestor = (item: { subtitle: string }) => ({ subtitle: item.subtitle });

async function filtrar() {
  appStore.spiner = true;

  mastersStore.master_filtro.pagina = 1;
  mastersStore.master_filtro.limite = 10;

  await mastersStore._getTotalMasterList();
  await appStore._getMasterList();

  mastersStore.master_filtrarData =
    !mastersStore.master_filtrarData;

  appStore.spiner = false;
}
async function activarPort(id_transport: number) {
  await appStore._getPortBegin({ id_transport: id_transport });
  await appStore._getPortEnd({ id_transport: id_transport });
}
async function limpiar() {
  appStore.spiner = true;

  frmFiltro.value!.reset();

  mastersStore.master_filtro.status_operativo = "";
  mastersStore.master_filtro.status_administrativo = "";
  mastersStore.master_filtro.pagina = 1;
  mastersStore.master_filtro.limite = 10;

  await mastersStore._getTotalMasterList();
  await appStore._getMasterList();

  mastersStore.master_filtrarData =
    !mastersStore.master_filtrarData;

  appStore.spiner = false;
}
</script>

<template>
  <v-card
    elevation="0"
    class="fm"
  >
    <header class="fm__head">
      <v-icon size="34">
        mdi-file-search-outline
      </v-icon>
      <h2 class="fm__titulo">
        EXPEDIENTES MÁSTER
      </h2>
      <v-btn
        icon="mdi-close"
        variant="text"
        color="white"
        aria-label="Cerrar filtros"
        @click="mastersStore.master_filtrarData = !mastersStore.master_filtrarData"
      />
    </header>
    <div class="fm__sub">
      <v-icon size="30">
        mdi-filter-outline
      </v-icon>
      FILTRAR REGISTROS
    </div>

    <v-card-text class="fm__body">
      <v-form ref="frmFiltro">
        <!-- <v-autocomplete
          :items="masterusuariosStore.lstCanales"
          item-title="descripcion"
          item-value="id"
          label="Canal"
          density="compact"
          v-model="mastersStore.master_filtro.id_canal"
        /> -->

        <v-autocomplete
          v-model="mastersStore.master_filtro.id_sentido"
          :items="appStore.itemsModality"
          item-title="name"
          item-value="id"
          label="Sentido"
          prepend-inner-icon="mdi-swap-horizontal"
          variant="outlined"
          density="comfortable"
          clearable
          class="fm__campo"
        />

        <v-autocomplete
          v-model="mastersStore.master_filtro.id_tipo_embarque"
          :items="appStore.itemsShipment"
          item-title="embarque"
          item-value="id"
          label="Tipo Embarque"
          prepend-inner-icon="mdi-office-building-outline"
          variant="outlined"
          density="comfortable"
          class="fm__campo"
          return-object
          @update:model-value="
            activarPort(
              mastersStore.master_filtro.id_tipo_embarque.id_transport,
            )
          "
        />

        <v-autocomplete
          v-model="mastersStore.master_filtro.id_origen"
          :items="appStore.itemsPortBegin"
          item-title="name"
          item-value="id_port"
          label="Origen"
          prepend-inner-icon="mdi-web"
          variant="outlined"
          density="comfortable"
          clearable
          class="fm__campo"
        />

        <v-autocomplete
          v-model="mastersStore.master_filtro.id_destino"
          :items="appStore.itemsPortEnd"
          item-title="name"
          item-value="id_port"
          label="Destino"
          prepend-inner-icon="mdi-flag"
          variant="outlined"
          density="comfortable"
          clearable
          class="fm__campo"
        />

        <v-autocomplete
          v-model="mastersStore.master_filtro.id_agente"
          :items="appStore.itemsProveedorList"
          item-title="namelong"
          item-value="id"
          label="Agente"
          prepend-inner-icon="mdi-account"
          variant="outlined"
          density="comfortable"
          clearable
          class="fm__campo"
        />

        <div class="fm__par">
          <v-select
            v-model="mastersStore.master_filtro.gestion"
            :items="OPCIONES_GESTION"
            label="Gestión"
            prepend-inner-icon="mdi-check-decagram-outline"
            variant="outlined"
            density="comfortable"
            class="fm__campo"
          />
          <v-autocomplete
            v-model="mastersStore.master_filtro.id_gestion_user"
            :items="gestores"
            :item-props="subtituloGestor"
            :loading="cargandoGestores"
            label="Gestionado por"
            prepend-inner-icon="mdi-account-check-outline"
            no-data-text="Nadie ha confirmado la gestión de un expediente con ese nombre"
            variant="outlined"
            density="comfortable"
            clearable
            class="fm__campo"
          />
        </div>

        <div class="fm__par">
          <FormatFecha
            v-model="mastersStore.master_filtro.fecha_etd_desde"
            label="Fecha ETD Desde"
            prepend-inner-icon="mdi-calendar"
            density="comfortable"
            :outlined="true"
            :clearable="true"
            field-class="fm__campo"
          />
          <FormatFecha
            v-model="mastersStore.master_filtro.fecha_etd_hasta"
            label="Fecha ETD Hasta"
            prepend-inner-icon="mdi-calendar"
            density="comfortable"
            :outlined="true"
            :clearable="true"
            field-class="fm__campo"
          />
          <FormatFecha
            v-model="mastersStore.master_filtro.fecha_eta_desde"
            label="Fecha ETA Desde"
            prepend-inner-icon="mdi-calendar"
            density="comfortable"
            :outlined="true"
            :clearable="true"
            field-class="fm__campo"
          />
          <FormatFecha
            v-model="mastersStore.master_filtro.fecha_eta_hasta"
            label="Fecha ETA Hasta"
            prepend-inner-icon="mdi-calendar"
            density="comfortable"
            :outlined="true"
            :clearable="true"
            field-class="fm__campo"
          />
        </div>

        <div class="fm__par fm__estados">
          <section class="fm__estado fm__estado--op">
            <h3 class="fm__estado-head">
              <v-icon size="26">
                mdi-cog
              </v-icon>
              Estado Operativo
            </h3>
            <v-radio-group
              v-model="mastersStore.master_filtro.status_operativo"
              color="primary"
              hide-details
              class="fm__radios"
            >
              <v-radio
                label="Abierto"
                value="0"
              />
              <v-radio
                label="Cerrado"
                value="1"
              />
              <v-radio
                label="Todos"
                value="2"
              />
            </v-radio-group>
          </section>

          <section class="fm__estado fm__estado--adm">
            <h3 class="fm__estado-head">
              <v-icon size="26">
                mdi-shield-check
              </v-icon>
              Estado Administrativo
            </h3>
            <v-radio-group
              v-model="mastersStore.master_filtro.status_administrativo"
              color="success"
              hide-details
              class="fm__radios"
            >
              <v-radio
                label="Abierto"
                value="0"
              />
              <v-radio
                label="Cerrado"
                value="1"
              />
              <v-radio
                label="Todos"
                value="2"
              />
            </v-radio-group>
          </section>
        </div>
      </v-form>
    </v-card-text>

    <footer class="fm__pie">
      <v-btn
        variant="outlined"
        size="large"
        prepend-icon="mdi-refresh"
        class="fm__btn fm__btn--limpiar"
        @click="limpiar()"
      >
        Limpiar
      </v-btn>
      <v-spacer />
      <v-btn
        variant="flat"
        size="large"
        prepend-icon="mdi-close"
        class="fm__btn fm__btn--cancelar"
        @click="mastersStore.master_filtrarData = !mastersStore.master_filtrarData"
      >
        Cancelar
      </v-btn>
      <v-btn
        variant="flat"
        size="large"
        prepend-icon="mdi-check"
        class="fm__btn fm__btn--aceptar"
        @click="filtrar()"
      >
        Aceptar
      </v-btn>
    </footer>
  </v-card>
</template>

<style scoped>
.fm {
  overflow: hidden;
  border-radius: 20px !important;
}
.fm__head {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 14px 26px 24px;
  color: #ffffff;
  background: linear-gradient(90deg, #12306b, #1a4fb4);
}
.fm__titulo {
  flex: 1;
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 0.3px;
}
.fm__sub {
  position: relative;
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: -14px;
  padding: 14px 24px;
  font-size: 22px;
  font-weight: 800;
  color: #0f1f3d;
  background: #e5effd;
  border-radius: 16px 16px 0 0;
}
.fm__sub .v-icon {
  color: #1f73e8;
}
.fm__body {
  padding: 18px 20px 4px !important;
}
.fm__campo {
  margin-bottom: 4px;
}
.fm__campo :deep(.v-field__prepend-inner .v-icon),
:deep(.fm__campo .v-field__prepend-inner .v-icon) {
  color: #1a4fb4;
  opacity: 1;
}
.fm__par {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 14px;
}
.fm__estados {
  gap: 14px;
  margin-top: 6px;
}
.fm__estado {
  overflow: hidden;
  border: 1px solid #d3dbe8;
  border-radius: 14px;
}
.fm__estado-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 10px 16px;
  font-size: 17px;
  font-weight: 800;
}
.fm__estado--op .fm__estado-head {
  color: #0f1f3d;
  background: #e5effd;
}
.fm__estado--op .fm__estado-head .v-icon {
  color: #1f73e8;
}
.fm__estado--adm .fm__estado-head {
  color: #14532d;
  background: #e1f5e4;
}
.fm__estado--adm .fm__estado-head .v-icon {
  color: #2e9e4f;
}
.fm__radios {
  padding: 6px 12px 8px;
}
.fm__pie {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 12px 20px 0;
  padding: 14px 0 18px;
  border-top: 1px solid #e3e8f0;
}
.fm__btn {
  font-weight: 700 !important;
  text-transform: none !important;
  letter-spacing: 0 !important;
  border-radius: 12px !important;
}
.fm__btn--limpiar {
  color: #1a4fb4 !important;
  border: 2px solid #1a4fb4 !important;
}
.fm__btn--cancelar {
  color: #1f2a44 !important;
  background: #e8ecf3 !important;
  border: 1px solid #c9d3e3 !important;
}
.fm__btn--aceptar {
  color: #ffffff !important;
  background: #1557d6 !important;
}
@media (max-width: 600px) {
  .fm__par {
    grid-template-columns: 1fr;
  }
  .fm__titulo,
  .fm__sub {
    font-size: 18px;
  }
  .fm__pie {
    flex-wrap: wrap;
  }
  .fm__btn {
    flex: 1 1 auto;
  }
}
</style>
