<script setup lang="ts">
// "Imprimir Gerencia" (columna Acciones): factura o proforma, solicitud de pago, Control de Gastos y soporte bancario
// en un solo PDF. Se arma en segundo plano y al estar listo se abre la impresión.
import { imprimirGerencia } from "@/utils/imprimirGerencia";

defineProps<{ idSolicitud: number }>();
const TITULO = "Imprimir Gerencia: factura o proforma, solicitud de pago, Control de Gastos y soporte bancario";
</script>

<template>
  <v-btn
    icon="mdi-file-pdf-box"
    variant="flat"
    size="small"
    color="red-darken-2"
    :title="TITULO"
    :aria-label="TITULO"
    data-modo-ver="permitido"
    @click.stop="imprimirGerencia(idSolicitud)"
  />
</template>
