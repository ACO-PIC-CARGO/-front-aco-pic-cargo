<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { abrirArchivo } from "@/composables/useVisorArchivo";
import { descargarArchivo } from "@/utils/descargarArchivo";
import { useSoportePagoAvisoInbox } from "./useSoportePagoAvisoInbox";
import { fechaCorta, montoConMoneda, type SoportePagoAviso } from "./soportePagoAviso";

// Aviso al subir / eliminar el soporte de pago de una solicitud (Bancos > Solicitudes de Pago).
// Llega a vendedor, Pricing, Tráfico, Administración y Gerencia de la cotización (nunca a quien lo subió).
const props = defineProps<{
  socket: {
    on(event: string, listener: (aviso: SoportePagoAviso) => void): unknown;
    off(event: string, listener: (aviso: SoportePagoAviso) => void): unknown;
  };
}>();

const router = useRouter();
const { current, pendientes, dismiss } = useSoportePagoAvisoInbox(props.socket);

const eliminado = computed(() => current.value?.tipo === "SOPORTE_ELIMINADO");

const detalles = computed(() => {
  const aviso = current.value;
  if (!aviso) return [];
  const filas = [
    { icon: "mdi-domain", label: "Proveedor", value: aviso.proveedor || "—" },
    { icon: "mdi-cash", label: eliminado.value ? "Monto" : "Monto pagado", value: montoConMoneda(aviso.monto, aviso.moneda), destacado: true },
  ];
  if (!eliminado.value) filas.push({ icon: "mdi-calendar-check", label: "Fecha de pago", value: fechaCorta(aviso.fechapago) });
  filas.push({
    icon: eliminado.value ? "mdi-account-remove-outline" : "mdi-account-arrow-up-outline",
    label: eliminado.value ? "Eliminado por" : "Subido por",
    value: `${aviso.usuario || "—"} · ${fechaCorta(aviso.created_at)}`,
  });
  return filas;
});

function verCotizacion() {
  const aviso = dismiss();
  if (!aviso?.quote_id) return;
  const destino = router.resolve({
    name: "verQuote",
    params: { id: aviso.quote_id, step: 5 },
  });
  window.open(destino.href, "_blank", "noopener");
}
</script>

<template>
  <v-dialog
    :model-value="!!current"
    persistent
    max-width="480"
  >
    <article
      v-if="current"
      class="spa"
      :class="{ 'spa--eliminado': eliminado }"
      role="alertdialog"
      aria-labelledby="spa-titulo"
      aria-describedby="spa-mensaje"
    >
      <header class="spa__header">
        <span
          class="spa__header-icon"
          aria-hidden="true"
        >
          <v-icon size="34">{{ eliminado ? "mdi-file-remove-outline" : "mdi-cash-check" }}</v-icon>
        </span>
        <div class="spa__header-text">
          <p class="spa__eyebrow">
            Pago a proveedor
          </p>
          <h2
            id="spa-titulo"
            class="spa__title"
          >
            {{ eliminado ? "Soporte de pago eliminado" : "Soporte de pago registrado" }}
          </h2>
        </div>
        <span
          v-if="pendientes > 1"
          class="spa__counter"
          :title="`${pendientes} avisos pendientes`"
        >1 / {{ pendientes }}</span>
      </header>

      <div class="spa__body">
        <p
          id="spa-mensaje"
          class="spa__message"
        >
          <template v-if="current.quote_id">
            {{ eliminado ? "Se eliminó el soporte del pago" : "El pago" }} asociado al cliente
            <strong>{{ current.cliente || "—" }}</strong>, del expediente
            <strong>{{ current.expediente || "—" }}</strong>, de la cotización
            <strong>N.° {{ current.quote_code }}</strong><template v-if="eliminado">.
              El paso <strong>«Pago a proveedor»</strong> dejará de verse en el instructivo hasta que se suba un nuevo soporte.
            </template><template v-else>
              ya tiene su soporte de pago. Puedes revisarlo en el paso <strong>«Pago a proveedor»</strong> del instructivo de la cotización.
            </template>
          </template>
          <template v-else>
            {{ eliminado ? "Se eliminó el soporte del pago" : "Se subió el soporte del pago" }} al proveedor del expediente
            <strong>{{ current.expediente || "—" }}</strong>.
            <template v-if="eliminado">
              La solicitud volvió a «Listo para transferir».
            </template>
          </template>
        </p>

        <dl class="spa__details">
          <div
            v-for="fila in detalles"
            :key="fila.label"
            class="spa__row"
          >
            <span
              class="spa__tile"
              aria-hidden="true"
            ><v-icon size="20">{{ fila.icon }}</v-icon></span>
            <dt class="spa__label">
              {{ fila.label }}
            </dt>
            <dd
              class="spa__value"
              :class="{ 'spa__value--strong': fila.destacado }"
            >
              {{ fila.value }}
            </dd>
          </div>
        </dl>

        <!-- soporte de pago: verlo (modal en celular / pestaña en web) o descargarlo, sin cerrar el aviso -->
        <div
          v-if="current.soporte_path"
          class="spa__soporte"
        >
          <span
            class="spa__soporte-icon"
            aria-hidden="true"
          ><v-icon size="22">mdi-file-document-check-outline</v-icon></span>
          <span class="spa__soporte-text">Soporte de pago</span>
          <v-btn
            size="small"
            variant="tonal"
            color="success"
            prepend-icon="mdi-eye-outline"
            class="spa__soporte-btn"
            @click="abrirArchivo(current.soporte_path)"
          >
            Ver pago
          </v-btn>
          <v-btn
            size="small"
            variant="tonal"
            color="success"
            prepend-icon="mdi-download"
            class="spa__soporte-btn"
            @click="descargarArchivo(current.soporte_path)"
          >
            Descargar
          </v-btn>
        </div>

        <div class="spa__actions">
          <v-btn
            class="spa__close"
            variant="outlined"
            height="44"
            @click="dismiss()"
          >
            Entendido
          </v-btn>
          <v-btn
            v-if="current.quote_id"
            class="spa__view"
            variant="flat"
            height="44"
            prepend-icon="mdi-eye-outline"
            @click="verCotizacion"
          >
            Ver cotización
            <v-icon
              end
              size="18"
            >
              mdi-open-in-new
            </v-icon>
          </v-btn>
        </div>
      </div>
    </article>
  </v-dialog>
</template>

<style scoped>
.spa {
  --spa-accent: #15803d;
  --spa-accent-dark: #0f5f2d;
  --spa-soft: #e8f6ee;
  --spa-ink: #0d1836;
  --spa-muted: #5b6b86;
  --spa-line: #e3e9f2;
  --spa-blue: #1a6fe0;

  overflow: hidden;
  border-radius: 22px;
  background: #fff;
  box-shadow: 0 18px 40px rgb(13 24 54 / 22%);
  color: var(--spa-ink);
}
.spa--eliminado {
  --spa-accent: #c62828;
  --spa-accent-dark: #951c1c;
  --spa-soft: #fdecec;
}
.spa__header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px 20px;
  background: linear-gradient(135deg, var(--spa-accent) 0%, var(--spa-accent-dark) 100%);
  color: #fff;
}
.spa__header-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 54px;
  height: 54px;
  border-radius: 16px;
  background: rgb(255 255 255 / 18%);
}
.spa__header-text {
  flex: 1;
  min-width: 0;
}
.spa__eyebrow {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  opacity: 0.85;
}
.spa__title {
  margin: 2px 0 0;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.15;
}
.spa__counter {
  flex: none;
  align-self: flex-start;
  padding: 2px 10px;
  border-radius: 999px;
  background: rgb(255 255 255 / 22%);
  font-size: 12px;
  font-weight: 700;
}
.spa__body {
  padding: 18px 20px 20px;
}
.spa__message {
  margin: 0;
  padding: 12px 14px;
  border-left: 4px solid var(--spa-accent);
  border-radius: 10px;
  background: var(--spa-soft);
  font-size: 15px;
  line-height: 1.45;
}
.spa__message strong {
  font-weight: 800;
}
.spa__details {
  margin: 14px 0 0;
}
.spa__row {
  display: grid;
  grid-template-columns: 36px 120px 1fr;
  align-items: center;
  gap: 10px;
  padding: 8px 2px;
  border-bottom: 1px solid var(--spa-line);
}
.spa__row:last-child {
  border-bottom: 0;
}
.spa__tile {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: #eaf2ff;
  color: var(--spa-blue);
}
.spa__label {
  color: var(--spa-muted);
  font-size: 13px;
  font-weight: 600;
}
.spa__value {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.spa__value--strong {
  color: var(--spa-accent);
  font-size: 17px;
  font-weight: 800;
}
.spa__soporte {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px dashed #9fd5b3;
  border-radius: 12px;
  background: #f4fbf6;
}
.spa__soporte-icon {
  display: inline-flex;
  color: #15803d;
}
.spa__soporte-text {
  flex: 1;
  min-width: 110px;
  font-size: 14px;
  font-weight: 700;
}
.spa__soporte-btn {
  border-radius: 10px;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: none;
}
.spa__actions {
  display: flex;
  gap: 10px;
  margin-top: 18px;
}
.spa__actions > * {
  flex: 1;
}
.spa__close,
.spa__view {
  border-radius: 12px;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: none;
}
.spa__close {
  color: var(--spa-muted);
  border-color: var(--spa-line);
}
.spa__view {
  background: var(--spa-blue);
  color: #fff;
}

@media (max-width: 480px) {
  .spa__header {
    padding: 14px 16px;
  }
  .spa__header-icon {
    width: 44px;
    height: 44px;
  }
  .spa__title {
    font-size: 17px;
  }
  .spa__body {
    padding: 14px 14px 16px;
  }
  .spa__row {
    grid-template-columns: 32px 1fr;
    row-gap: 0;
  }
  .spa__tile {
    grid-row: span 2;
    width: 32px;
    height: 32px;
  }
  .spa__actions {
    flex-direction: column-reverse;
  }
}
</style>
