<script setup lang="ts">
// Panel de filtros compartido: Lista de Expedientes (máster) y Reporte Control de File.
// Solo edita el objeto de filtros; quien lo usa decide qué hacer al Aceptar / Limpiar / Cerrar.
import { onMounted, ref } from "vue";
import http from "@/api/http";
import type { ApiResponse } from "@/types/api";
import type { FiltroExpedientesRaiz } from "@/types/app";
import { useAppStore } from "@/stores/app";
import FormatFecha from "../comun/FormatFecha.vue";
import PanelFiltros from "./PanelFiltros.vue";

withDefaults(defineProps<{ titulo?: string; cargando?: boolean }>(), {
  titulo: "EXPEDIENTES MÁSTER",
  cargando: false,
});
const emit = defineEmits<{ aceptar: []; limpiar: []; cerrar: [] }>();
const filtro = defineModel<FiltroExpedientesRaiz>({ required: true });

const appStore = useAppStore();

// Gestión confirmada ("Ya lo estoy gestionando" del aviso de expediente nuevo)
const OPCIONES_GESTION = [
  { title: "Todas", value: null },
  { title: "Sin gestión confirmada", value: "SIN" },
  { title: "Con gestión confirmada", value: "CON" },
];
// Confirmación de salida / llegada / disponibilidad del máster
const CONFIRMACIONES = [
  { campo: "salidaflag", titulo: "Salida", icono: "mdi-ferry" },
  { campo: "llegadaflag", titulo: "Llegada", icono: "mdi-anchor" },
  { campo: "disponibilidadflag", titulo: "Disponibilidad", icono: "mdi-package-variant-closed-check" },
] as const;

interface Gestor { id_user: number; nombre: string; cantidad: number }
const gestores = ref<{ value: number; title: string; subtitle: string }[]>([]);
const cargandoGestores = ref(false);
async function cargarGestores() {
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
}
const subtituloGestor = (item: { subtitle: string }) => ({ subtitle: item.subtitle });

// catálogos que el panel necesita; cada pantalla puede no haberlos cargado aún
const cargandoCatalogos = ref(false);
onMounted(async () => {
  void cargarGestores();
  const pendientes = [
    !appStore.itemsModality.length && appStore._getModality(),
    !appStore.itemsShipment.length && appStore._getShipment(),
    !appStore.itemsProveedorList.length && appStore._getProveedor(),
    !appStore.itemsOperadorList.length && appStore._getOperador(),
  ].filter(Boolean);
  if (!pendientes.length) return;
  cargandoCatalogos.value = true;
  await Promise.all(pendientes);
  cargandoCatalogos.value = false;
});

// nombres de lo elegido, para imprimirlos en los PDF ("Filtros aplicados"); el filtro real va por id
function nombreDe<T>(lista: T[], valor: unknown, clave: keyof T, texto: keyof T): string | null {
  if (valor === null || valor === undefined || valor === "") return null;
  const item = lista.find((x) => String(x[clave]) === String(valor));
  return item ? String(item[texto] ?? "") || null : null;
}
function aceptar() {
  const f = filtro.value;
  f.nombres = {
    tipo_embarque: f.id_tipo_embarque?.embarque ?? null,
    puerto_origen: nombreDe(appStore.itemsPortBegin, f.id_origen, "id_port", "name"),
    puerto_destino: nombreDe(appStore.itemsPortEnd, f.id_destino, "id_port", "name"),
    agente: nombreDe(appStore.itemsProveedorList, f.id_agente, "id", "namelong"),
    operador: nombreDe(appStore.itemsOperadorList, f.id_operador, "id", "namelong"),
    gestionado_por: nombreDe(gestores.value, f.id_gestion_user, "value", "title"),
  };
  emit("aceptar");
}

async function activarPort(id_transport?: number) {
  if (!id_transport) return;
  await appStore._getPortBegin({ id_transport });
  await appStore._getPortEnd({ id_transport });
}
</script>

<template>
  <PanelFiltros
    :titulo="titulo"
    icono="mdi-file-search-outline"
    :cargando="cargando"
    @aceptar="aceptar()"
    @limpiar="emit('limpiar')"
    @cerrar="emit('cerrar')"
  >
    <!-- campos propios de cada pantalla (p. ej. Exp. Máster y Cliente en houses) -->
    <slot name="inicio" />
    <!-- <v-autocomplete
      :items="masterusuariosStore.lstCanales"
      item-title="descripcion"
      item-value="id"
      label="Canal"
      density="compact"
      v-model="filtro.id_canal"
    /> -->

    <v-autocomplete
      v-model="filtro.id_sentido"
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
      v-model="filtro.id_tipo_embarque"
      :items="appStore.itemsShipment"
      item-title="embarque"
      item-value="id"
      label="Tipo Embarque"
      prepend-inner-icon="mdi-office-building-outline"
      variant="outlined"
      density="comfortable"
      class="fm__campo"
      return-object
      clearable
      :loading="cargandoCatalogos"
      @update:model-value="activarPort(filtro.id_tipo_embarque?.id_transport)"
    />

    <v-autocomplete
      v-model="filtro.id_origen"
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
      v-model="filtro.id_destino"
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
      v-model="filtro.id_agente"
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

    <v-autocomplete
      v-model="filtro.id_operador"
      :items="appStore.itemsOperadorList"
      item-title="namelong"
      item-value="id"
      label="Operador"
      prepend-inner-icon="mdi-account-tie"
      :loading="cargandoCatalogos"
      no-data-text="No hay un operador con ese nombre"
      variant="outlined"
      density="comfortable"
      clearable
      class="fm__campo"
    />

    <div class="fm__par">
      <v-select
        v-model="filtro.gestion"
        :items="OPCIONES_GESTION"
        label="Gestión"
        prepend-inner-icon="mdi-check-decagram-outline"
        variant="outlined"
        density="comfortable"
        class="fm__campo"
      />
      <v-autocomplete
        v-model="filtro.id_gestion_user"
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
        v-model="filtro.fecha_etd_desde"
        label="Fecha ETD Desde"
        prepend-inner-icon="mdi-calendar"
        density="comfortable"
        :outlined="true"
        :clearable="true"
        field-class="fm__campo"
      />
      <FormatFecha
        v-model="filtro.fecha_etd_hasta"
        label="Fecha ETD Hasta"
        prepend-inner-icon="mdi-calendar"
        density="comfortable"
        :outlined="true"
        :clearable="true"
        field-class="fm__campo"
      />
      <FormatFecha
        v-model="filtro.fecha_eta_desde"
        label="Fecha ETA Desde"
        prepend-inner-icon="mdi-calendar"
        density="comfortable"
        :outlined="true"
        :clearable="true"
        field-class="fm__campo"
      />
      <FormatFecha
        v-model="filtro.fecha_eta_hasta"
        label="Fecha ETA Hasta"
        prepend-inner-icon="mdi-calendar"
        density="comfortable"
        :outlined="true"
        :clearable="true"
        field-class="fm__campo"
      />
      <FormatFecha
        v-model="filtro.fecha_disp_desde"
        label="Disponibilidad Desde"
        prepend-inner-icon="mdi-calendar-check"
        density="comfortable"
        :outlined="true"
        :clearable="true"
        field-class="fm__campo"
      />
      <FormatFecha
        v-model="filtro.fecha_disp_hasta"
        label="Disponibilidad Hasta"
        prepend-inner-icon="mdi-calendar-check"
        density="comfortable"
        :outlined="true"
        :clearable="true"
        field-class="fm__campo"
      />
    </div>

    <section class="fm__estado fm__conf">
      <h3 class="fm__estado-head fm__conf-head">
        <v-icon size="26">
          mdi-check-circle-outline
        </v-icon>
        Confirmación del máster
      </h3>
      <div
        v-for="c in CONFIRMACIONES"
        :key="c.campo"
        class="fm__conf-fila"
      >
        <span class="fm__conf-titulo">
          <v-icon size="20">{{ c.icono }}</v-icon>
          {{ c.titulo }}
        </span>
        <v-radio-group
          v-model="filtro[c.campo]"
          inline
          hide-details
          density="compact"
          color="primary"
        >
          <v-radio
            label="Sí"
            :value="true"
          />
          <v-radio
            label="No"
            :value="false"
          />
          <v-radio
            label="Todos"
            :value="null"
          />
        </v-radio-group>
      </div>
    </section>

    <div class="fm__par fm__estados">
      <section class="fm__estado fm__estado--op">
        <h3 class="fm__estado-head">
          <v-icon size="26">
            mdi-cog
          </v-icon>
          Estado Operativo
        </h3>
        <v-radio-group
          v-model="filtro.status_operativo"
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
          v-model="filtro.status_administrativo"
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
  </PanelFiltros>
</template>

<style scoped>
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
.fm__conf {
  margin: 6px 0 14px;
}
.fm__conf-head {
  color: #0f1f3d;
  background: #e5effd;
}
.fm__conf-head .v-icon {
  color: #1f73e8;
}
.fm__conf-fila {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  padding: 4px 16px;
  border-top: 1px solid #edf1f7;
}
.fm__conf-titulo {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 140px;
  font-weight: 600;
  color: #1f2a44;
}
.fm__conf-titulo .v-icon {
  color: #1a4fb4;
}
.fm__radios {
  padding: 6px 12px 8px;
}
@media (max-width: 600px) {
  .fm__par {
    grid-template-columns: 1fr;
  }
}
</style>
