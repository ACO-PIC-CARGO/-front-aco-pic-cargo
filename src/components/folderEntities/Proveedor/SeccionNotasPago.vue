<script setup lang="ts">
// Pestaña "Notas para Pagos" del proveedor: lo que aquí se escriba sale solo en la solicitud de pago
// y en el listado móvil de solicitudes. Se guarda con el botón Guardar del proveedor.
import { computed } from "vue";
import { useEntitiesStore } from "@/stores/entities";
import ClienteCard from "../Cliente/ClienteCard.vue";
import "../Cliente/clienteCards.css";

const entitiesStore = useEntitiesStore();
const editing = computed(() => !entitiesStore.isReadonly);
const nota = computed(() => entitiesStore.proveedor.nota_pago ?? "");
</script>

<template>
  <ClienteCard
    title="Notas para Pagos"
    subtitle="Esta nota aparece automáticamente en cada solicitud de pago de este proveedor y en el listado móvil."
    icon="mdi-note-alert-outline"
  >
    <v-textarea
      v-if="editing"
      v-model="entitiesStore.proveedor.nota_pago"
      aria-label="Notas para pagos"
      placeholder="Ej.: Pagar solo contra factura original. Enviar el comprobante a pagos@proveedor.com."
      density="compact"
      variant="outlined"
      rows="5"
      auto-grow
      counter="2000"
      maxlength="2000"
      hide-details="auto"
    />
    <p
      v-else
      class="notas-pago"
      :class="{ 'notas-pago--vacia': !nota }"
    >
      {{ nota || "Sin notas para pagos." }}
    </p>
  </ClienteCard>
</template>

<style scoped>
.notas-pago {
  margin: 0;
  color: #14264e;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.notas-pago--vacia {
  color: #6b7a90;
  font-style: italic;
}
</style>
