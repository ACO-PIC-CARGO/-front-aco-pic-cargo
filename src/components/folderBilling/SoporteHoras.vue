<script setup lang="ts">
import { fechaCorta } from "@/components/folderBanks/SoportePagoAvisos/soportePagoAviso";

// Soporte de pago: hora en que se subió el archivo y hora en que salió el aviso
defineProps<{
  subido?: string | null;
  aviso?: string | null;
}>();
</script>

<template>
  <div
    v-if="subido"
    class="soporte-horas"
  >
    <span title="Hora en que se subió el soporte de pago">
      <v-icon size="13">mdi-upload-outline</v-icon>
      Subido: {{ fechaCorta(subido) }}
    </span>
    <span title="Hora en que se envió el aviso del pago">
      <v-icon size="13">mdi-bell-outline</v-icon>
      Aviso: {{ aviso ? fechaCorta(aviso) : "sin aviso" }}
    </span>
  </div>
</template>

<style scoped>
.soporte-horas {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  font-size: 11px;
  line-height: 1.3;
  color: #5b6b82;
  white-space: nowrap;
}
</style>
