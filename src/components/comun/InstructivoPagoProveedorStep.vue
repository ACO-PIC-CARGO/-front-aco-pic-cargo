<script setup lang="ts">
import { abrirArchivo } from "@/composables/useVisorArchivo";
import { descargarArchivo } from "@/utils/descargarArchivo";
import {
  fechaCorta,
  montoConMoneda,
  type SoportePagoProveedor,
} from "@/components/folderBanks/SoportePagoAvisos/soportePagoAviso";

// Paso 12 del instructivo: soportes de pago al proveedor subidos en Bancos > Solicitudes de Pago (solo lectura)
defineProps<{ soportes: SoportePagoProveedor[] }>();
</script>

<template>
  <ul class="ipp">
    <li
      v-for="s in soportes"
      :key="s.id"
      class="ipp__card"
    >
      <div class="ipp__top">
        <span
          class="ipp__badge"
          aria-hidden="true"
        ><v-icon size="22">mdi-cash-check</v-icon></span>
        <div class="ipp__who">
          <p class="ipp__proveedor">
            {{ s.proveedor || "—" }}
          </p>
          <p class="ipp__exp">
            Exp. {{ s.expediente || "—" }}
          </p>
        </div>
        <p class="ipp__monto">
          {{ montoConMoneda(s.monto, s.moneda) }}
        </p>
      </div>

      <dl class="ipp__grid">
        <div>
          <dt>Fecha de pago</dt>
          <dd>{{ fechaCorta(s.fechapago) }}</dd>
        </div>
        <div v-if="s.banco_salida">
          <dt>Cuenta de salida</dt>
          <dd>{{ s.banco_salida }}<span v-if="s.cuenta_salida"> · {{ s.cuenta_salida }}</span></dd>
        </div>
        <div>
          <dt>Soporte subido por</dt>
          <dd>{{ s.usuario_pagado || "—" }} · {{ fechaCorta(s.fecha_registropago) }}</dd>
        </div>
      </dl>

      <div class="ipp__actions">
        <v-btn
          size="small"
          variant="tonal"
          color="primary"
          prepend-icon="mdi-eye-outline"
          @click="abrirArchivo(s.soporte_path)"
        >
          Ver soporte
        </v-btn>
        <v-btn
          size="small"
          variant="text"
          color="primary"
          prepend-icon="mdi-download"
          @click="descargarArchivo(s.soporte_path)"
        >
          Descargar
        </v-btn>
      </div>
    </li>
  </ul>
</template>

<style scoped>
.ipp {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.ipp__card {
  padding: 12px;
  border: 1px solid #cfe8d8;
  border-radius: 12px;
  background: #f6fbf8;
}
.ipp__top {
  display: flex;
  align-items: center;
  gap: 10px;
}
.ipp__badge {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: #22a559;
  color: #fff;
}
.ipp__who {
  flex: 1;
  min-width: 0;
}
.ipp__proveedor {
  margin: 0;
  color: #1f2a44;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.ipp__exp {
  margin: 0;
  color: #5b6b85;
  font-size: 12px;
}
.ipp__monto {
  flex: none;
  margin: 0;
  color: #15803d;
  font-size: 16px;
  font-weight: 800;
  white-space: nowrap;
}
.ipp__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 8px 14px;
  margin: 10px 0 0;
  padding-top: 10px;
  border-top: 1px dashed #cfe8d8;
}
.ipp__grid dt {
  color: #5b6b85;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.3px;
}
.ipp__grid dd {
  margin: 0;
  color: #1f2a44;
  font-size: 13px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.ipp__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
</style>
