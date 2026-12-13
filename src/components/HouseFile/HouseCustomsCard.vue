<script setup lang="ts">
import { onMounted } from "vue";
import { storeToRefs } from "pinia";
import { useHousesStore } from "@/stores/houses";
import { useHouseEditStore } from "@/stores/houseEdit";
import { useMasterusuariosStore } from "@/stores/masterusuarios";

defineProps<{ editing?: boolean }>();

const housesStore = useHousesStore();
const { form } = storeToRefs(useHouseEditStore());
const masterusuariosStore = useMasterusuariosStore();

const CANAL_COLORS: Record<string, string> = {
  ROJO: "#E53935",
  VERDE: "#43A047",
  NARANJA: "#FB8C00",
  AMARILLO: "#FDD835",
};

function canalColor(canal?: string | null): string {
  return CANAL_COLORS[String(canal ?? "").trim().toUpperCase()] ?? "#9E9E9E";
}

onMounted(() => {
  if (!masterusuariosStore.lstCanales.length) masterusuariosStore.cargarMasterDetalleCanal();
});
</script>

<template>
  <v-card
    tag="section"
    variant="flat"
    border
    rounded="lg"
    class="pa-3"
    aria-labelledby="house-customs-title"
  >
    <h2
      id="house-customs-title"
      class="text-title-small font-weight-bold mt-0 mb-2"
    >
      Datos de Aduana
    </h2>
    <v-row
      v-if="editing"
      density="compact"
    >
      <v-col
        cols="12"
        md="7"
      >
        <v-text-field
          v-model="form.nro_declaracion_aduana"
          label="N° de declaración"
          maxlength="255"
          density="compact"
          hide-details="auto"
          :readonly="false"
        />
      </v-col>
      <v-col
        cols="12"
        md="5"
      >
        <v-select
          v-model="form.canal_aduana"
          :items="masterusuariosStore.lstCanales"
          item-title="descripcion"
          item-value="descripcion"
          label="Canal"
          density="compact"
          hide-details="auto"
          clearable
        >
          <template #item="{ props: itemProps, item }">
            <v-list-item v-bind="itemProps">
              <template #prepend>
                <span
                  class="canal-dot mr-3"
                  :style="{ backgroundColor: canalColor(item.descripcion) }"
                  aria-hidden="true"
                />
              </template>
            </v-list-item>
          </template>
          <template #selection="{ item }">
            <span class="d-inline-flex align-center">
              <span
                class="canal-dot mr-2"
                :style="{ backgroundColor: canalColor(item.descripcion) }"
                aria-hidden="true"
              />
              {{ item.descripcion }}
            </span>
          </template>
        </v-select>
      </v-col>
    </v-row>
    <div
      v-else
      class="d-flex flex-wrap gc-8 gr-2"
    >
      <div>
        <div class="text-body-small text-medium-emphasis">
          N° de declaración
        </div>
        <div class="text-body-medium font-weight-bold">
          {{ housesStore.house.nro_declaracion_aduana || "—" }}
        </div>
      </div>
      <div>
        <div class="text-body-small text-medium-emphasis">
          Canal
        </div>
        <div class="text-body-medium font-weight-bold d-flex align-center">
          <span
            v-if="housesStore.house.canal_aduana"
            class="canal-dot mr-2"
            :style="{ backgroundColor: canalColor(housesStore.house.canal_aduana) }"
            aria-hidden="true"
          />
          {{ housesStore.house.canal_aduana || "—" }}
        </div>
      </div>
    </div>
  </v-card>
</template>

<style scoped>
.canal-dot {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.06);
}
</style>
