<script setup lang="ts">
// Diseño común de Nuevo, Editar y Ver usuario: título con botones y una tarjeta con la cabecera del usuario y dos
// pestañas. Los dos paneles quedan siempre montados (v-show) para que Guardar valide también la pestaña oculta.
import { computed } from "vue";

export type PestanaFicha = "personal" | "acceso";

const props = withDefaults(
  defineProps<{
    titulo: string;
    nombres?: string;
    apellidoPaterno?: string;
    apellidoMaterno?: string;
    /** texto cuando todavía no hay nombre escrito */
    sinNombre?: string;
    subtitulo?: string;
    activo: boolean;
    creado?: string | null;
    actualizado?: string | null;
  }>(),
  {
    nombres: "",
    apellidoPaterno: "",
    apellidoMaterno: "",
    sinNombre: "Usuario",
    subtitulo: "",
    creado: null,
    actualizado: null,
  },
);
const tab = defineModel<PestanaFicha>("tab", { required: true });

const nombreCompleto = computed(
  () => [props.nombres, props.apellidoPaterno, props.apellidoMaterno].filter(Boolean).join(" ") || props.sinNombre,
);
const iniciales = computed(
  () =>
    [props.nombres, props.apellidoPaterno]
      .map((parte) => String(parte ?? "").trim().charAt(0))
      .join("")
      .toUpperCase() || "U",
);
</script>

<template>
  <div class="us">
    <div class="us__barra">
      <h1 class="us__titulo">
        {{ titulo }}
      </h1>
      <div class="us__acciones">
        <slot name="acciones" />
      </div>
    </div>

    <div class="us__card">
      <header class="us__cab">
        <div class="us__avatar">
          {{ iniciales }}
        </div>
        <div class="us__quien">
          <h2 class="us__nombre">
            {{ nombreCompleto }}
          </h2>
          <p class="us__rolestexto">
            {{ subtitulo }}
          </p>
        </div>
        <span class="us__sep" />
        <span
          class="us__estado"
          :class="activo ? 'us__estado--on' : 'us__estado--off'"
        >
          <v-icon size="24">{{ activo ? "mdi-check-circle" : "mdi-close-circle" }}</v-icon>
          {{ activo ? "Activo" : "Inactivo" }}
        </span>
        <div
          v-if="creado || actualizado"
          class="us__fechas"
        >
          <span v-if="creado">
            <v-icon size="20">mdi-calendar-month-outline</v-icon>
            Creado: {{ creado }}
          </span>
          <span v-if="actualizado">
            <v-icon size="20">mdi-clock-outline</v-icon>
            Últ. actualización: {{ actualizado }}
          </span>
        </div>
      </header>

      <v-tabs
        v-model="tab"
        class="us__tabs"
        color="#0e8f8a"
        height="44"
      >
        <v-tab value="personal">
          Información personal
        </v-tab>
        <v-tab value="acceso">
          Acceso y permisos
        </v-tab>
      </v-tabs>

      <div
        v-show="tab === 'personal'"
        class="us__panel"
        data-tab="personal"
      >
        <slot name="personal" />
      </div>
      <div
        v-show="tab === 'acceso'"
        class="us__panel"
        data-tab="acceso"
      >
        <slot name="acceso" />
      </div>
    </div>
  </div>
</template>

<!-- sin scoped: el contenido de los paneles lo ponen Nuevo y Editar; todo va bajo el prefijo .us -->
<style>
.us {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 1240px;
  margin: 0 auto;
}
.us__barra {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 16px;
}
.us__titulo {
  margin: 0;
  font-size: 1.6rem;
  font-weight: 800;
  line-height: 1.2;
  color: #0f172a;
}
.us__acciones {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.us__card {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  box-shadow: 0 2px 10px rgb(15 23 42 / 5%);
}
.us__cab {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 28px;
  padding: 14px 24px 8px;
}
.us__avatar {
  display: grid;
  place-items: center;
  flex: none;
  width: 60px;
  height: 60px;
  border-radius: 50%;
  font-size: 1.5rem;
  font-weight: 800;
  color: #fff;
  background: linear-gradient(160deg, #22c1bb 0%, #0e8f8a 100%);
}
.us__quien {
  min-width: 0;
  max-width: 440px;
}
.us__nombre {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 800;
  line-height: 1.3;
  color: #0f172a;
  overflow-wrap: anywhere;
}
.us__rolestexto {
  margin: 2px 0 0;
  color: #475569;
}
.us__sep {
  align-self: stretch;
  width: 1px;
  background: #e2e8f0;
}
.us__estado {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 20px;
  border-radius: 999px;
  font-weight: 700;
  font-size: 1.15rem;
}
.us__estado--on {
  color: #15803d;
  background: #dcfce7;
}
.us__estado--off {
  color: #64748b;
  background: #f1f5f9;
}
.us__fechas {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-left: auto;
  padding-left: 24px;
  border-left: 1px solid #e2e8f0;
  color: #334155;
  font-size: 0.875rem;
}
.us__fechas span {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
.us__tabs {
  margin: 0 24px;
  border-bottom: 1px solid #e2e8f0;
}
.us__tabs .v-tab.v-btn {
  font-size: 1rem;
  font-weight: 500;
  text-transform: none;
  letter-spacing: 0;
}
.us__tabs .v-tab.v-tab--selected {
  font-weight: 700;
}
.us__tabs .v-tab__slider {
  height: 4px;
  border-radius: 4px;
}
.us__panel {
  padding: 16px 24px 22px;
}
/* 6 columnas: --3 = media fila, --2 = un tercio, --6 = fila completa */
.us__grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 10px 24px;
}
.us__c2 {
  grid-column: span 2;
}
.us__c3 {
  grid-column: span 3;
}
.us__c6 {
  grid-column: 1 / -1;
}
.us__label {
  display: block;
  margin-bottom: 3px;
  font-size: 0.875rem;
  font-weight: 700;
  color: #1f2d3d;
}
.us .v-field--variant-outlined {
  border-radius: 10px;
  background: #fff;
}
.us .v-field--error {
  background: #fdecec;
}
/* los campos que no se editan se siguen leyendo bien */
.us .v-input--disabled .v-field--disabled {
  opacity: 0.8;
  background: #f8fafc;
}
.us__ayuda {
  margin: 4px 2px 0;
  font-size: 0.8rem;
  color: #64748b;
}
.us__seccion + .us__seccion {
  margin-top: 20px;
  padding-top: 18px;
  border-top: 1px solid #e2e8f0;
}
.us__subtitulo {
  margin: 0 0 12px;
  font-size: 1.25rem;
  font-weight: 800;
  color: #0f172a;
}
.us__agregar {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}
.us__agregar .v-input {
  flex: 1 1 auto;
}
.us__asignados {
  display: flex;
  align-items: flex-start;
  gap: 8px 18px;
  margin-top: 16px;
}
.us__asignados-titulo {
  flex: none;
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  line-height: 32px;
  color: #1f2d3d;
}
.us__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.us__chip.v-chip {
  font-weight: 700;
  color: #15803d;
  background: #dcfce7;
}
.us__chip--mas.v-chip {
  color: #0e8f8a;
  background: #e6f6f5;
}
.us__vacio {
  line-height: 32px;
  color: #64748b;
  font-size: 0.875rem;
}
.us__nota {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 14px;
  padding: 10px 14px;
  border-radius: 10px;
  background: #e8f2fd;
  color: #1e3a5f;
  font-size: 0.875rem;
}
.us__nota .v-icon {
  color: #1d6fd8;
}
.us__btn.v-btn {
  height: 42px;
  border-radius: 10px;
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
}
.us__btn--verde.v-btn {
  color: #fff;
  background: linear-gradient(180deg, #14b3ad 0%, #0e9e98 100%);
}
.us__agregar .us__btn.v-btn {
  height: 40px;
  min-width: 150px;
}
@media (max-width: 960px) {
  .us__fechas {
    margin-left: 0;
    padding-left: 0;
    border-left: 0;
  }
}
@media (max-width: 700px) {
  .us__cab,
  .us__panel {
    padding-inline: 14px;
  }
  .us__tabs {
    margin-inline: 14px;
  }
  /* las dos pestañas entran completas en el celular */
  .us__tabs .v-tab.v-btn {
    flex: 1 1 0;
    min-width: 0;
    padding-inline: 4px;
    font-size: 0.9rem;
  }
  .us__sep {
    display: none;
  }
  .us__grid > * {
    grid-column: 1 / -1;
  }
  .us__acciones {
    width: 100%;
  }
  .us__acciones .v-btn {
    flex: 1 1 0;
  }
  .us__agregar,
  .us__asignados {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
