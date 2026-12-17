<script setup lang="ts">
import { computed, ref, watch } from "vue";
import ListaDestinatarios from "./ListaDestinatarios.vue";
import type { GrupoLista } from "./ListaDestinatarios.vue";

// Combo que al abrirse muestra un árbol (p. ej. Rol → Usuario) con casillas: todos, un grupo entero o uno por uno.
// Cerrado se ve como el select de siempre: el primero elegido y "+N" con los demás.
const props = withDefaults(defineProps<{
  grupos: GrupoLista[];
  disabled?: boolean;
  placeholder?: string;
  icon?: string;
  buscarPlaceholder?: string;
  sinResultados?: string;
  nombrePlural?: string;
  // false: se elige uno solo y el combo se cierra al elegirlo
  multiple?: boolean;
}>(), {
  disabled: false,
  placeholder: "Seleccione una opción...",
  icon: "mdi-account-multiple-outline",
  buscarPlaceholder: "Buscar...",
  sinResultados: "No hay resultados con ese texto",
  nombrePlural: "elegidos",
  multiple: true,
});
const seleccion = defineModel<number[]>({ required: true });
const abierto = ref(false);

const titulos = computed(() => {
  const mapa = new Map<number, string>();
  for (const g of props.grupos) for (const i of g.items) if (!mapa.has(i.value)) mapa.set(i.value, i.title);
  return mapa;
});
const primero = computed(() => (seleccion.value.length ? titulos.value.get(seleccion.value[0]!) ?? "Elegido" : ""));
watch(seleccion, (ids) => {
  if (!props.multiple && ids.length) abierto.value = false;
});
const resto = computed(() => seleccion.value.slice(1).map((id) => titulos.value.get(id) ?? "Elegido"));
</script>

<template>
  <v-menu
    v-model="abierto"
    :close-on-content-click="false"
    :disabled="disabled"
    location="bottom start"
    max-height="520"
  >
    <template #activator="{ props: activador }">
      <button
        type="button"
        v-bind="activador"
        class="sarb"
        :class="{ 'sarb--abierto': abierto, 'sarb--off': disabled }"
        :disabled="disabled"
      >
        <v-icon
          size="22"
          class="sarb__icono"
        >
          {{ icon }}
        </v-icon>
        <span
          v-if="!seleccion.length"
          class="sarb__placeholder"
        >{{ placeholder }}</span>
        <span
          v-else
          class="sarb__valor"
        >
          <span class="sarb__primero">
            <v-icon size="18">mdi-account</v-icon>
            {{ primero }}
          </span>
          <span
            v-if="resto.length"
            class="sarb__mas"
            :title="resto.join(', ')"
          >
            <v-icon size="16">mdi-account-multiple</v-icon>
            +{{ resto.length }}
          </span>
        </span>
        <v-icon
          v-if="seleccion.length && !disabled"
          size="20"
          class="sarb__limpiar"
          aria-label="Quitar todos"
          @click.stop="seleccion = []"
        >
          mdi-close-circle
        </v-icon>
        <v-icon size="24">
          {{ abierto ? "mdi-menu-up" : "mdi-menu-down" }}
        </v-icon>
      </button>
    </template>

    <ListaDestinatarios
      v-model="seleccion"
      :grupos="grupos"
      :disabled="disabled"
      :buscar-placeholder="buscarPlaceholder"
      :sin-resultados="sinResultados"
      :nombre-plural="nombrePlural"
      :unico="!multiple"
      class="sarb__panel"
    />
  </v-menu>
</template>

<style scoped>
.sarb {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 56px;
  padding: 8px 12px;
  border: 1px solid rgb(0 0 0 / 38%);
  border-radius: 0 0 12px 12px;
  background: #fff;
  text-align: left;
}
.sarb:hover {
  border-color: rgb(0 0 0 / 87%);
}
.sarb--abierto {
  border-color: rgb(var(--v-theme-primary));
  box-shadow: inset 0 0 0 1px rgb(var(--v-theme-primary));
}
.sarb--off {
  opacity: 0.6;
  cursor: default;
}
.sarb__icono {
  color: #64748b;
}
.sarb__placeholder {
  flex: 1;
  color: #94a3b8;
}
.sarb__valor {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  min-width: 0;
}
.sarb__primero {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 700;
  color: #0f172a;
  overflow-wrap: anywhere;
}
.sarb__mas {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border-radius: 999px;
  background: #e2ecfd;
  color: #1e4fb0;
  font-weight: 800;
}
.sarb__limpiar {
  color: #94a3b8;
}
.sarb__panel {
  min-width: 340px;
  border-top: 1px solid #cfd8e6;
  border-radius: 12px;
  box-shadow: 0 10px 30px rgb(15 35 80 / 18%);
}
</style>
