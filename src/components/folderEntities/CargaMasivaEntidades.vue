<script setup lang="ts">
import CargaMasivaExcel from "@/components/comun/CargaMasivaExcel.vue";
import type { ColumnaCarga, ConfigCarga } from "@/components/comun/cargaMasiva";

// Carga masiva de clientes o de proveedores. Las columnas son las del formato que arma el servidor (entidadesBulkLoad).
const { tipo } = defineProps<{ tipo: "cliente" | "proveedor" }>();

const nombre: ColumnaCarga = { key: "nombre", titulo: "Nombre completo o razón social" };
const comunes: ColumnaCarga[] = [
  { key: "transaccion", titulo: "Nacional o internacional" },
  { key: "tipo_documento", titulo: "Tipo de documento" },
  { key: "documento", titulo: "Documento" },
  { key: "pais", titulo: "País" },
  { key: "direccion", titulo: "Dirección" },
  { key: "contacto", titulo: "Persona de contacto" },
  { key: "correo", titulo: "Correo" },
  { key: "telefono", titulo: "Teléfono" },
];
const notas: ColumnaCarga = { key: "notas", titulo: "Notas" };

const CONFIG: Record<typeof tipo, ConfigCarga> = {
  cliente: {
    url: "clientes_carga_masiva",
    uno: "cliente",
    varios: "clientes",
    formato: "Formato_carga_clientes.xlsx",
    listado: "listClientes",
    escogibles: ["pais"],
    ayudaCorregir: "Puedes corregir aquí mismo el documento y escoger el país o dejarlo en blanco.",
    corregible: "documento",
    porEnvio: 25,
    columnas: [{ key: "tipo_persona", titulo: "Tipo de cliente" }, nombre, ...comunes, notas],
    identifica: { key: "documento", titulo: "Documento" },
    leyendo: "Validando los datos y buscando clientes repetidos…",
    confirmar: "Quedarán en el listado de clientes.",
  },
  proveedor: {
    url: "proveedores_carga_masiva",
    uno: "proveedor",
    varios: "proveedores",
    formato: "Formato_carga_proveedores.xlsx",
    listado: "listProveedor",
    escogibles: ["tipo_proveedor", "pais"],
    ayudaCorregir: "Puedes corregir aquí mismo el documento y escoger el tipo de proveedor y el país, o dejarlos en blanco.",
    corregible: "documento",
    porEnvio: 25,
    columnas: [
      { key: "tipo_proveedor", titulo: "Tipo de proveedor" },
      nombre,
      ...comunes,
      { key: "producto", titulo: "Productos que vende" },
      notas,
    ],
    identifica: { key: "documento", titulo: "Documento" },
    leyendo: "Validando los datos y buscando proveedores repetidos…",
    confirmar: "Quedarán en el listado de proveedores.",
  },
};
</script>

<template>
  <CargaMasivaExcel :config="CONFIG[tipo]" />
</template>
