<script setup lang="ts">
import CargaMasivaExcel from "@/components/comun/CargaMasivaExcel.vue";
import type { ConfigCarga } from "@/components/comun/cargaMasiva";
import { COLUMNAS } from "./usersBulkLoad";

const config: ConfigCarga = {
  url: "usuarios_carga_masiva",
  uno: "usuario",
  varios: "usuarios",
  formato: "Formato_carga_usuarios.xlsx",
  listado: "listUser",
  columnas: COLUMNAS,
  identifica: { key: "correo", titulo: "Usuario" },
  leyendo: "Validando los datos y los correos…",
  confirmar: "A cada uno le llegará un correo con su clave de acceso.",
  textoCelda: (campo, valor) => (campo === "clave" ? (valor ? "••••••••" : "La crea el sistema") : null),
};
</script>

<template>
  <CargaMasivaExcel :config="config" />
</template>
