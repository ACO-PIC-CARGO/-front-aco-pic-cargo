<script setup lang="ts">
import { computed, ref } from "vue";
import Swal from "sweetalert2";
import { useDisplay } from "vuetify";
import { useRouter } from "vue-router";
import { abrirArchivo } from "@/composables/useVisorArchivo";
import { descargarArchivo } from "@/utils/descargarArchivo";
import { quoteRouteOf } from "@/utils/trafficSend";
import { useSoportePagoAvisoInbox } from "./useSoportePagoAvisoInbox";
import { confirmarGestionExpediente, esAvisoExpediente, esAvisoModificada, fechaCorta, montoConMoneda, type SoportePagoAviso } from "./soportePagoAviso";
import SolicitudModificadaAviso from "./SolicitudModificadaAviso.vue";
import ExpedienteNuevoAviso from "./ExpedienteNuevoAviso.vue";
import { infoDeAviso, useAlertaRegistro } from "@/composables/useAlertaRegistro";

// Alertas de Pagos a proveedores e Ingresos: solicitud de pago, soporte de pago subido / eliminado, solicitud de
// confirmación de ingreso e ingreso confirmado. Llegan a los usuarios de "Configuración de notificaciones"
// (+ el vendedor o quien solicitó el pago en la fase 2), nunca a quien hizo la acción.
const props = defineProps<{
  socket: {
    on(event: string, listener: (aviso: SoportePagoAviso) => void): unknown;
    off(event: string, listener: (aviso: SoportePagoAviso) => void): unknown;
  };
}>();

const router = useRouter();
const { current, avisos, pendientes, dismiss, dismissAll, postpone } = useSoportePagoAvisoInbox(props.socket);
const { smAndDown } = useDisplay();


// más de una alerta: tabla (Expediente | Proveedor | Monto | Fecha | Soporte) y "Cerrar" las deja vistas
const modificada = computed(() => !!current.value && esAvisoModificada(current.value.tipo));
const expediente = computed(() => !!current.value && esAvisoExpediente(current.value.tipo));
const enTabla = computed(() => pendientes.value > 1 && !modificada.value && !expediente.value);

// Registro de alertas (GERENCIA): mostrado con su imagen y cada botón que se pulse
const dialogo = ref<{ contentEl?: HTMLElement | null } | null>(null);
useAlertaRegistro(
  computed(() => dialogo.value?.contentEl ?? null),
  computed(() =>
    current.value ? infoDeAviso("aviso-soporte-pago", "SOPORTE_PAGO", current.value, enTabla.value ? avisos.value : undefined) : null,
  ),
);

// "Ya lo estoy gestionando": guarda fecha y usuario y lleva al expediente (master o expediente de Tráfico).
// Si otro usuario ya lo tomó (avisos a la vez), no se pisa: se muestra quién y desde cuándo.
const confirmando = ref(false);
async function gestionarExpediente() {
  const aviso = current.value;
  if (!aviso || confirmando.value) return;
  confirmando.value = true;
  try {
    const respuesta = await confirmarGestionExpediente(aviso.aviso_id);
    const gestion = respuesta.data?.[0];
    if (!respuesta.estadoflag || !gestion) {
      void Swal.fire({ icon: "warning", title: "No se pudo confirmar", text: respuesta.mensaje || "Intenta de nuevo." });
      return;
    }
    dismiss();
    if (gestion.yagestionadoflag) {
      await Swal.fire({ icon: "info", title: "Ya tiene gestión", text: respuesta.mensaje, confirmButtonText: "Ver expediente" });
    }
    if (gestion.tipo === "EXP_CREADO" && gestion.id_master) {
      void router.push({ name: "controlMasterEditar", params: { id: gestion.id_master } });
    } else if (gestion.id_house) {
      // embarque de Tráfico: aún no tiene master, se abre su house para trabajarlo
      void router.push({ name: "trafficEditar", params: { id: gestion.id_house } });
    }
  } catch {
    void Swal.fire({ icon: "error", title: "No se pudo confirmar", text: "Revisa tu conexión e intenta de nuevo." });
  } finally {
    confirmando.value = false;
  }
}

// aviso de expediente: "Ver instructivo" abre la cotización en su instructivo (otra pestaña) y el aviso vuelve a
// salir la próxima vez, hasta que se marque "Ya lo estoy gestionando"
function verInstructivoExpediente() {
  const aviso = postpone();
  const datos = aviso?.datos;
  if (!datos?.id_quote) return;
  const destino = router.resolve(quoteRouteOf({ quote_kind: datos.quote_kind ?? "PRICING", id_quote: datos.id_quote }, 5));
  window.open(destino.href, "_blank", "noopener");
}
// solo el expediente, sin el correlativo ("2026-01751-0002" -> "2026-01751")
const soloExpediente = (valor: string | null | undefined) => (valor ? valor.replace(/-\d{4}$/, "") : "—");
const TITULO_TABLA: Record<string, string> = {
  SOPORTE_SUBIDO: "Soportes de pago a proveedor",
  SOPORTE_ELIMINADO: "Soportes de pago eliminados",
  PAGO_SOLICITADO: "Solicitudes de pago a proveedor",
  COBRO_SOLICITADO: "Solicitudes de confirmación de ingreso",
  COBRO_CONFIRMADO: "Ingresos confirmados",
};
const tiposTabla = computed(() => [...new Set(avisos.value.map((a) => a.tipo))]);
const tituloTabla = computed(() =>
  tiposTabla.value.length === 1 ? TITULO_TABLA[tiposTabla.value[0]!] ?? "Alertas" : "Alertas de pagos e ingresos");
// cobros: el cliente; pagos: el proveedor
const esCobro = (tipo: string) => tipo.startsWith("COBRO_");
const soloCobros = computed(() => avisos.value.every((a) => esCobro(a.tipo)));
const nombreTabla = computed(() =>
  soloCobros.value ? "Cliente" : avisos.value.some((a) => esCobro(a.tipo)) ? "Proveedor / Cliente" : "Proveedor");
const ETIQUETA_TIPO: Record<string, string> = {
  SOPORTE_SUBIDO: "Pago realizado",
  SOPORTE_ELIMINADO: "Soporte eliminado",
  PAGO_SOLICITADO: "Solicitud de pago",
  PAGO_NUEVO: "Nuevo pago",
  COBRO_SOLICITADO: "Confirmar ingreso",
  COBRO_CONFIRMADO: "Ingreso confirmado",
};

const eliminado = computed(() => current.value?.tipo === "SOPORTE_ELIMINADO");

// avisos nuevos (solicitud de pago e ingresos): título, color y etiquetas
const TIPOS_NUEVOS: Record<string, { eyebrow: string; titulo: string; icono: string; tono: "ok" | "info";
  monto: string; fecha: string; por: string; soporte: string }> = {
  PAGO_SOLICITADO: { eyebrow: "Pago a proveedor", titulo: "Solicitud de pago al proveedor", icono: "mdi-email-arrow-right-outline",
    tono: "info", monto: "Monto a pagar", fecha: "Fecha de solicitud", por: "Solicitado por", soporte: "Soporte" },
  PAGO_NUEVO: { eyebrow: "Pago a proveedor", titulo: "Nuevo pago a proveedor", icono: "mdi-cash-plus",
    tono: "info", monto: "Monto a pagar", fecha: "Fecha de registro", por: "Registrado por", soporte: "Soporte" },
  COBRO_SOLICITADO: { eyebrow: "Ingresos", titulo: "Solicitud de confirmación de ingreso", icono: "mdi-cash-clock",
    tono: "info", monto: "Monto del pago", fecha: "Fecha de depósito", por: "Enviado por", soporte: "Voucher del cliente" },
  COBRO_CONFIRMADO: { eyebrow: "Ingresos", titulo: "Ingreso confirmado", icono: "mdi-bank-check",
    tono: "ok", monto: "Monto ingresado", fecha: "Fecha de ingreso", por: "Confirmado por", soporte: "Soporte bancario" },
};
const nuevo = computed(() => (current.value ? TIPOS_NUEVOS[current.value.tipo] ?? null : null));

const detalles = computed(() => {
  const aviso = current.value;
  if (!aviso) return [];
  const conf = nuevo.value;
  if (conf) {
    const filas: { icon: string; label: string; value: string; destacado?: boolean }[] = [
      { icon: "mdi-folder-outline", label: "Expediente", value: soloExpediente(aviso.expediente) },
      { icon: "mdi-account-outline", label: "Cliente", value: aviso.cliente || "—" },
    ];
    if (aviso.proveedor) filas.push({ icon: "mdi-domain", label: "Proveedor", value: aviso.proveedor });
    if (aviso.codigo_cobro) filas.push({ icon: "mdi-pound", label: "Solicitud", value: aviso.codigo_cobro });
    // nuevo pago con proveedores en distintas monedas: el monto de cada uno ya va junto al proveedor
    if (!(aviso.tipo === "PAGO_NUEVO" && (aviso.monto === null || aviso.monto === undefined))) {
      filas.push({ icon: "mdi-cash", label: conf.monto, value: montoConMoneda(aviso.monto, aviso.moneda), destacado: true });
    }
    filas.push(
      { icon: "mdi-calendar-check", label: conf.fecha, value: fechaCorta(aviso.fechapago) },
      { icon: "mdi-account-arrow-up-outline", label: conf.por, value: `${aviso.usuario || "—"} · ${fechaCorta(aviso.created_at)}` },
    );
    return filas;
  }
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
    ref="dialogo"
    :model-value="!!current"
    persistent
    :max-width="enTabla ? 980 : modificada ? 680 : expediente ? 720 : 480"
    :fullscreen="enTabla && smAndDown"
    :scrollable="enTabla"
  >
    <!-- a quien rechazó: la solicitud se corrigió y volvió a Solicitado -->
    <!-- al aprobar una cotización: expediente creado / embarque de Tráfico -->
    <ExpedienteNuevoAviso
      v-if="expediente && current"
      :aviso="current"
      :pendientes="pendientes"
      @despues="postpone()"
      @instructivo="verInstructivoExpediente"
      :confirmando="confirmando"
      @gestionando="gestionarExpediente"
    />
    <SolicitudModificadaAviso
      v-else-if="modificada && current"
      :aviso="current"
      :pendientes="pendientes"
      @cerrar="dismiss()"
    />
    <!-- más de una alerta: tabla -->
    <article
      v-else-if="enTabla"
      class="spl"
      role="alertdialog"
      aria-labelledby="spl-titulo"
    >
      <header class="spl__header">
        <v-icon size="38">
          mdi-credit-card-check-outline
        </v-icon>
        <span class="spl__divider" />
        <h2
          id="spl-titulo"
          class="spl__title"
        >
          {{ tituloTabla }}
        </h2>
        <span
          class="spl__count"
          :title="`${pendientes} alertas sin revisar`"
        >{{ pendientes }}</span>
      </header>
      <div class="spl__body">
        <div class="spl__table">
          <div class="spl__head">
            <span><v-icon size="20">mdi-folder-outline</v-icon> Expediente</span>
            <span><v-icon size="20">{{ soloCobros ? "mdi-account-outline" : "mdi-domain" }}</v-icon> {{ nombreTabla }}</span>
            <span><v-icon size="20">mdi-cash</v-icon> Monto</span>
            <span><v-icon size="20">mdi-calendar-month-outline</v-icon> Fecha de Pago</span>
            <span><v-icon size="20">mdi-paperclip</v-icon> Soporte</span>
          </div>
          <div
            v-for="a in avisos"
            :key="a.aviso_id"
            class="spl__row"
          >
            <span
              class="spl__cell"
              data-label="Expediente"
            ><span class="spl__exp">{{ soloExpediente(a.expediente) }}</span></span>
            <span
              class="spl__cell spl__nombre"
              :data-label="nombreTabla"
            >
              {{ (esCobro(a.tipo) ? a.cliente : a.proveedor) || "—" }}
              <small
                v-if="tiposTabla.length > 1"
                class="spl__tipo"
              >{{ ETIQUETA_TIPO[a.tipo] ?? a.tipo }}</small>
            </span>
            <span
              class="spl__cell"
              data-label="Monto"
            ><span class="spl__monto">{{ a.tipo === "PAGO_NUEVO" && (a.monto === null || a.monto === undefined) ? "Varias monedas" : montoConMoneda(a.monto, a.moneda) }}</span></span>
            <span
              class="spl__cell spl__fecha"
              data-label="Fecha de Pago"
            >{{ fechaCorta(a.fechapago) }}</span>
            <span
              class="spl__cell spl__soporte"
              data-label="Soporte"
            >
              <template v-if="a.soporte_path">
                <v-btn
                  variant="tonal"
                  color="primary"
                  prepend-icon="mdi-eye-outline"
                  class="spl__btn"
                  @click="abrirArchivo(a.soporte_path)"
                >Ver</v-btn>
                <v-btn
                  variant="tonal"
                  color="success"
                  prepend-icon="mdi-download"
                  class="spl__btn"
                  @click="descargarArchivo(a.soporte_path)"
                >Descargar</v-btn>
              </template>
              <span
                v-else
                class="spl__sin"
              >Sin soporte</span>
            </span>
          </div>
        </div>
        <v-btn
          block
          variant="flat"
          height="48"
          class="spl__cerrar"
          @click="dismissAll()"
        >
          Cerrar
        </v-btn>
      </div>
    </article>
    <article
      v-else-if="current"
      class="spa"
      :class="{ 'spa--eliminado': eliminado, 'spa--info': nuevo?.tono === 'info' }"
      role="alertdialog"
      aria-labelledby="spa-titulo"
      aria-describedby="spa-mensaje"
    >
      <header class="spa__header">
        <span
          class="spa__header-icon"
          aria-hidden="true"
        >
          <v-icon size="34">{{ nuevo ? nuevo.icono : eliminado ? "mdi-file-remove-outline" : "mdi-cash-check" }}</v-icon>
        </span>
        <div class="spa__header-text">
          <p class="spa__eyebrow">
            {{ nuevo ? nuevo.eyebrow : "Pago a proveedor" }}
          </p>
          <h2
            id="spa-titulo"
            class="spa__title"
          >
            {{ nuevo ? nuevo.titulo : eliminado ? "Soporte de pago eliminado" : "Soporte de pago registrado" }}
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
          <template v-if="current.tipo === 'PAGO_SOLICITADO'">
            Se solicitó a Administración el pago al proveedor del expediente <strong>{{ soloExpediente(current.expediente) }}</strong>.
            Revísala en <strong>Bancos &gt; Solicitudes de Pago</strong>.
          </template>
          <template v-else-if="current.tipo === 'PAGO_NUEVO'">
            Se registró un nuevo pago a proveedor en la cotización <strong>N.° {{ current.quote_code || "—" }}</strong>,
            del expediente <strong>{{ soloExpediente(current.expediente) }}</strong>.
            Revísalo en el paso <strong>«Pago a proveedor»</strong> del instructivo.
          </template>
          <template v-else-if="current.tipo === 'COBRO_SOLICITADO'">
            Operaciones envió el pago del cliente <strong>{{ current.cliente || "—" }}</strong> para que se confirme el ingreso.
            Revísalo en <strong>Ingresos pendientes por confirmar</strong>.
          </template>
          <template v-else-if="current.tipo === 'COBRO_CONFIRMADO'">
            Administración confirmó el ingreso del cliente <strong>{{ current.cliente || "—" }}</strong> y cargó el soporte bancario.
          </template>
          <template v-else-if="current.quote_id">
            {{ eliminado ? "Se eliminó el soporte del pago" : "El pago" }} asociado al cliente
            <strong>{{ current.cliente || "—" }}</strong>, del expediente
            <strong>{{ soloExpediente(current.expediente) }}</strong>, de la cotización
            <strong>N.° {{ current.quote_code }}</strong><template v-if="eliminado">
              .
              El paso <strong>«Pago a proveedor»</strong> dejará de verse en el instructivo hasta que se suba un nuevo soporte.
            </template><template v-else>
              ya tiene su soporte de pago. Puedes revisarlo en el paso <strong>«Pago a proveedor»</strong> del instructivo de la cotización.
            </template>
          </template>
          <template v-else>
            {{ eliminado ? "Se eliminó el soporte del pago" : "Se subió el soporte del pago" }} al proveedor del expediente
            <strong>{{ soloExpediente(current.expediente) }}</strong>.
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
          <span class="spa__soporte-text">{{ nuevo ? nuevo.soporte : "Soporte de pago" }}</span>
          <v-btn
            size="small"
            variant="tonal"
            color="success"
            prepend-icon="mdi-eye-outline"
            class="spa__soporte-btn"
            @click="abrirArchivo(current.soporte_path)"
          >
            Ver soporte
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
/* ---------- varias alertas: tabla ---------- */
.spl {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 22px;
  background: #fff;
  box-shadow: 0 18px 40px rgb(13 24 54 / 22%);
  color: #0d1836;
}
.spl__header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 18px 22px;
  background: #0b4fb3;
  color: #fff;
}
.spl__divider {
  align-self: stretch;
  width: 2px;
  background: rgb(255 255 255 / 55%);
}
.spl__title {
  flex: 1;
  margin: 0;
  font-size: 1.35rem;
  font-weight: 900;
  text-transform: uppercase;
  line-height: 1.15;
}
.spl__count {
  min-width: 52px;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgb(255 255 255 / 22%);
  font-size: 1.2rem;
  font-weight: 900;
  text-align: center;
}
.spl__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 14px;
  overflow-y: auto;
}
.spl__table {
  border-radius: 14px;
  overflow: hidden;
}
.spl__head,
.spl__row {
  display: grid;
  grid-template-columns: 150px minmax(140px, 1fr) 170px 150px 230px;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
}
.spl__head {
  background: #e2eefc;
  font-weight: 800;
  color: #0b2a5b;
}
.spl__head span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.spl__row {
  border-bottom: 1px solid #e3e9f2;
}
.spl__exp {
  display: inline-block;
  padding: 6px 12px;
  border-radius: 10px;
  background: #e2eefc;
  font-weight: 900;
  color: #0b2a5b;
}
.spl__nombre {
  display: flex;
  flex-direction: column;
  font-weight: 600;
  text-transform: uppercase;
}
.spl__tipo {
  font-weight: 700;
  text-transform: none;
  color: #5b6b86;
}
.spl__monto {
  display: inline-block;
  padding: 6px 12px;
  border-radius: 10px;
  background: #e6f6ea;
  font-weight: 900;
  color: #14632d;
  white-space: nowrap;
}
.spl__fecha {
  white-space: nowrap;
}
.spl__soporte {
  display: flex;
  gap: 8px;
}
.spl__btn {
  text-transform: none;
  letter-spacing: 0;
  font-weight: 700;
}
.spl__sin {
  color: #5b6b86;
}
.spl__cerrar {
  background: #e5e9f0;
  color: #1f2937;
  font-weight: 700;
  font-size: 1.05rem;
  text-transform: none;
  letter-spacing: 0;
}
/* celular / tablet: cada alerta en tarjeta con su etiqueta */
@media (max-width: 959px) {
  .spl__head {
    display: none;
  }
  .spl__row {
    grid-template-columns: 1fr;
    gap: 6px;
    margin-bottom: 10px;
    border: 1px solid #e3e9f2;
    border-radius: 12px;
  }
  .spl__cell::before {
    content: attr(data-label);
    display: block;
    font-size: 0.78rem;
    font-weight: 700;
    color: #5b6b86;
  }
  .spl__title {
    font-size: 1.1rem;
  }
}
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
/* solicitudes (fase 1): azul */
.spa--info {
  --spa-accent: #1a6fe0;
  --spa-accent-dark: #0b4fc4;
  --spa-soft: #e8f0fe;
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
