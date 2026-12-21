<script setup lang="ts">
// Botón "Acciones" de una fila: lista de acciones con título, detalle e ícono.
// Lo usan Bancos > Solicitudes de pago y Control de Gastos > Solicitudes de Pagos Administración.
import { ref } from "vue";
import type { AccionFila } from "@/types/accionFila";
import type { useModoVer } from "@/composables/useModoVer";

defineProps<{
  acciones: AccionFila[];
  cargando?: boolean;
  /** El menú se monta fuera de la zona bloqueada por el modo ver: con esto se bloquea igual. */
  guardModoVer?: ReturnType<typeof useModoVer>;
}>();

const abierto = ref(false);
</script>

<template>
  <v-menu
    v-model="abierto"
    location="bottom end"
  >
    <template #activator="{ props: menu }">
      <v-btn
        v-bind="menu"
        size="small"
        variant="flat"
        color="primary"
        class="acciones-menu__btn"
        prepend-icon="mdi-dots-horizontal"
        append-icon="mdi-menu-down"
        data-modo-ver="permitido"
        :loading="cargando"
      >
        Acciones
      </v-btn>
    </template>
    <!-- se cierra también cuando el modo ver bloquea la acción, para que no tape el aviso -->
    <div @click.capture="abierto = false">
      <div
        class="acciones-menu"
        v-bind="guardModoVer"
      >
        <template
          v-for="(a, i) in acciones"
          :key="a.titulo"
        >
          <v-divider v-if="i > 0" />
          <button
            type="button"
            class="acciones-menu__item"
            :class="`acciones-menu__item--${a.color}`"
            :disabled="a.deshabilitado"
            :title="a.ayuda"
            :data-modo-ver="a.soloVer ? 'permitido' : undefined"
            @click="a.accion()"
          >
            <v-icon size="26">
              {{ a.icono }}
            </v-icon>
            <span>
              <b>{{ a.titulo }}</b>
              <small>{{ a.detalle }}</small>
            </span>
          </button>
        </template>
      </div>
    </div>
  </v-menu>
</template>

<style scoped>
.acciones-menu__btn {
  text-transform: none !important;
  letter-spacing: 0 !important;
  font-weight: 700 !important;
  border-radius: 8px !important;
  background: #1d4ed8 !important;
}
.acciones-menu {
  min-width: 290px;
  padding: 6px;
  border: 1px solid #e3e8f0;
  border-radius: 12px;
  background: #ffffff;
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.16);
}
.acciones-menu__item {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 10px 12px;
  border-radius: 8px;
  text-align: left;
}
.acciones-menu__item:hover:not(:disabled) {
  background: #f5f7fb;
}
.acciones-menu__item:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.acciones-menu__item span {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.acciones-menu__item b {
  font-size: 0.95rem;
}
.acciones-menu__item small {
  color: #5b6b86;
  font-size: 0.8rem;
}
.acciones-menu__item--azul .v-icon,
.acciones-menu__item--azul b {
  color: #1d4ed8;
}
.acciones-menu__item--rojo .v-icon,
.acciones-menu__item--rojo b {
  color: #dc2626;
}
.acciones-menu__item--naranja .v-icon,
.acciones-menu__item--naranja b {
  color: #ea8a0c;
}
.acciones-menu__item--morado .v-icon,
.acciones-menu__item--morado b {
  color: #6d28d9;
}
</style>
