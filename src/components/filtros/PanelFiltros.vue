<script setup lang="ts">
// Panel lateral de filtros (se abre a la derecha): cabecera, "FILTRAR REGISTROS" y Limpiar / Cancelar / Aceptar.
// Lo usan todas las pantallas con filtros para que se vean igual; los campos van en el slot.
withDefaults(defineProps<{ titulo: string; icono?: string; cargando?: boolean }>(), {
  icono: "mdi-filter-outline",
  cargando: false,
});
const emit = defineEmits<{ aceptar: []; limpiar: []; cerrar: [] }>();
</script>

<template>
  <v-card
    elevation="0"
    class="fm"
  >
    <header class="fm__head">
      <v-icon size="34">
        {{ icono }}
      </v-icon>
      <h2 class="fm__titulo">
        {{ titulo }}
      </h2>
      <v-btn
        icon="mdi-close"
        variant="text"
        color="white"
        aria-label="Cerrar filtros"
        @click="emit('cerrar')"
      />
    </header>
    <div class="fm__sub">
      <v-icon size="30">
        mdi-filter-outline
      </v-icon>
      FILTRAR REGISTROS
    </div>

    <v-card-text class="fm__body">
      <v-form @submit.prevent="emit('aceptar')">
        <slot />
      </v-form>
    </v-card-text>

    <footer class="fm__pie">
      <v-btn
        variant="outlined"
        size="large"
        prepend-icon="mdi-refresh"
        class="fm__btn fm__btn--limpiar"
        @click="emit('limpiar')"
      >
        Limpiar
      </v-btn>
      <v-spacer />
      <v-btn
        variant="flat"
        size="large"
        prepend-icon="mdi-close"
        class="fm__btn fm__btn--cancelar"
        @click="emit('cerrar')"
      >
        Cancelar
      </v-btn>
      <v-btn
        variant="flat"
        size="large"
        prepend-icon="mdi-check"
        class="fm__btn fm__btn--aceptar"
        :loading="cargando"
        @click="emit('aceptar')"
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
/* :deep para que también tome los campos que cada pantalla pone en el slot "inicio" */
.fm__body :deep(.fm__campo) {
  margin-bottom: 4px;
}
.fm__campo :deep(.v-field__prepend-inner .v-icon),
:deep(.fm__campo .v-field__prepend-inner .v-icon) {
  color: #1a4fb4;
  opacity: 1;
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
