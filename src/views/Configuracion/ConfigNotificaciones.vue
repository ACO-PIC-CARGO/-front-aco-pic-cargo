<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useDisplay } from "vuetify";
import { useAppStore } from "@/stores/app";
import { usePermissions } from "@/composables/usePermissions";
import { CONNECTION_ERROR_MESSAGE, notifySuccess, request } from "@/utils/request";
import SelectArbol from "@/components/Configuracion/SelectArbol.vue";
import type { GrupoLista } from "@/components/Configuracion/ListaDestinatarios.vue";
import Swal from "sweetalert2";

// EMPRESA Y USUARIO > Configuración de notificaciones: qué usuarios de Administración y de Operaciones reciben
// cada alerta de Ingresos y Pagos a proveedores. Se agregan / quitan destinatarios sin tocar el sistema.
// USR: alertas de "Aprobación de cotizaciones", que se configuran por usuario (cualquiera) o por rol
type Area = "ADM" | "OPE" | "USR";
interface Destinatario { id_user: number; area: Area; usuario: string; nombre: string }
interface Notificacion {
  codigo: string;
  modulo: "INGRESO" | "PAGO_INSTRUCTIVO" | "PAGO_CG" | "EXPEDIENTE" | "TAREA";
  fase: number;
  nombre: string;
  descripcion: string | null;
  automatico: string | null;
  orden: number;
  destinatarios: Destinatario[];
  porrolflag?: boolean;
  roles?: { id_position: number; nombre: string }[];
}
interface RolOpcion { id_position: number; nombre: string; usuarios: number }
interface UsuarioOpcion {
  id_user: number;
  usuario: string;
  nombre: string;
  perfiles: string | null;
  codigos_perfil: string[] | null;
  email?: string | null;
  roles?: { id_position: number; nombre: string }[] | null;
}

const MODULOS: { codigo: Notificacion["modulo"]; titulo: string; icono: string }[] = [
  { codigo: "INGRESO", titulo: "Ingresos", icono: "mdi-login-variant" },
  { codigo: "PAGO_INSTRUCTIVO", titulo: "Pagos a proveedores del instructivo", icono: "mdi-file-document-check-outline" },
  { codigo: "PAGO_CG", titulo: "Pagos directos desde el Control de Gastos", icono: "mdi-cash-minus" },
  { codigo: "EXPEDIENTE", titulo: "Aprobación de cotizaciones", icono: "mdi-folder-check-outline" },
  // no es una alerta: quiénes pueden enviar solicitudes de tareas desde el sobre de la cabecera
  { codigo: "TAREA", titulo: "Solicitudes de tareas", icono: "mdi-clipboard-check-outline" },
];
// TAREA es un permiso (quién puede enviar), las demás son alertas (quién las recibe)
const esPermiso = (n: Notificacion) => n.modulo === "TAREA";
// cada lista con su gente: códigos de perfil (table_position) que se ofrecen en cada área
const PERFILES_AREA: Record<Area, string[] | null> = { ADM: ["04", "01"], OPE: ["03", "E43", "01"], USR: null };
// todas las alertas: por rol (izquierda) y por usuario en árbol Rol → Usuario (derecha)
const areasDe = (): Area[] => ["USR"];

const appStore = useAppStore();
const { can } = usePermissions();
const { smAndDown } = useDisplay();
const puedeModificar = computed(() => can("configNotificaciones", "MODIFICAR"));

const cargando = ref(false);
const error = ref("");
const notificaciones = ref<Notificacion[]>([]);
const usuarios = ref<UsuarioOpcion[]>([]);
const roles = ref<RolOpcion[]>([]);
// roles elegidos en pantalla y guardados (alertas por rol)
const seleccionRoles = ref<Record<string, number[]>>({});
const guardadaRoles = ref<Record<string, number[]>>({});
// selección en pantalla y la guardada (para saber si hay cambios)
const seleccion = ref<Record<string, Record<Area, number[]>>>({});
const guardada = ref<Record<string, Record<Area, number[]>>>({});
const guardando = ref<string | null>(null);

// usuarios de la sucursal con los perfiles del área + los ya configurados en esa área que no estén en la lista
// (siempre con su nombre, nunca el id)
type Opcion = { value: number; title: string; subtitle: string };
// "Juanito Perez (juanito@empresa.com)"
const personaDe = (u: UsuarioOpcion) => `${u.nombre || u.usuario}${u.email ? ` (${u.email})` : ""}`;
const opcion = (u: UsuarioOpcion): Opcion => ({
  value: u.id_user,
  title: personaDe(u),
  subtitle: [u.usuario, u.perfiles].filter(Boolean).join(" · "),
});
function opcionesDe(codigo: string, area: Area): Opcion[] {
  const lista = usuarios.value
    .filter((u) => {
      const perfiles = PERFILES_AREA[area];
      return !perfiles || (u.codigos_perfil ?? []).some((c) => perfiles.includes(c));
    })
    .map(opcion);
  const ids = new Set(lista.map((o) => o.value));
  const n = notificaciones.value.find((x) => x.codigo === codigo);
  for (const d of n?.destinatarios ?? []) {
    if ((area !== "USR" && d.area !== area) || ids.has(d.id_user)) continue;
    ids.add(d.id_user);
    const u = usuarios.value.find((x) => x.id_user === d.id_user);
    lista.push(u
      ? { ...opcion(u), subtitle: `${opcion(u).subtitle} · otro perfil` }
      : { value: d.id_user, title: d.nombre || d.usuario, subtitle: `${d.usuario} · sin acceso a esta sucursal` });
  }
  return lista;
}
// árbol Rol → Usuario de las opciones del área: un usuario con varios roles sale en cada uno
// (marcarlo en uno lo marca en todos); los que no están en la sucursal, en su propio grupo
function arbolDe(codigo: string, area: Area): GrupoLista[] {
  const grupos = new Map<string, GrupoLista>();
  const grupo = (key: string, title: string) => {
    if (!grupos.has(key)) grupos.set(key, { key, title, items: [] });
    return grupos.get(key)!;
  };
  for (const o of opcionesDe(codigo, area)) {
    const u = usuarios.value.find((x) => x.id_user === o.value);
    const item = { value: o.value, title: o.title, subtitle: o.subtitle };
    if (!u) grupo("~fuera", "Sin acceso a esta sucursal").items.push(item);
    else if (!(u.roles ?? []).length) grupo("~sin-rol", "Sin rol").items.push(item);
    for (const r of u?.roles ?? []) grupo(`r${r.id_position}`, r.nombre).items.push(item);
  }
  return [...grupos.values()]
    .map((g) => ({ ...g, items: g.items.sort((a, b) => a.title.localeCompare(b.title)) }))
    .sort((a, b) => (a.key.startsWith("~") === b.key.startsWith("~") ? a.title.localeCompare(b.title) : a.key.startsWith("~") ? 1 : -1));
}
// "Administrador - Juanito Perez (juanito@empresa.com)" (para el "+N" y la lista debajo del combo)
const etiquetaDe = (u: UsuarioOpcion) => {
  const rolesU = (u.roles ?? []).map((r) => r.nombre).sort((a, b) => a.localeCompare(b));
  return `${rolesU.length ? rolesU.join(", ") : "Sin rol"} - ${personaDe(u)}`;
};
const nombres = computed(() => {
  const mapa = new Map<number, string>(usuarios.value.map((u) => [u.id_user, etiquetaDe(u)]));
  for (const n of notificaciones.value) for (const d of n.destinatarios) if (!mapa.has(d.id_user)) mapa.set(d.id_user, d.nombre || d.usuario);
  return mapa;
});
const nombreDe = (id: number) => nombres.value.get(id) ?? "Usuario";
// acordeón de secciones (Ingresos / Pagos del instructivo / Pagos del CG): al entrar, todas cerradas
const moduloAbierto = ref<string | null>(null);
// acordeón: una sola alerta abierta a la vez (al entrar, todas cerradas)
const abierta = ref<string | null>(null);
const porModulo =(modulo: Notificacion["modulo"]) => notificaciones.value.filter((n) => n.modulo === modulo);
const ordenados = (ids: number[]) => [...ids].sort((a, b) => a - b).join(",");
const cambiaronRoles = (codigo: string) =>
  ordenados(seleccionRoles.value[codigo] ?? []) !== ordenados(guardadaRoles.value[codigo] ?? []);
const hayCambios = (codigo: string) =>
  (["ADM", "OPE", "USR"] as Area[]).some((area) =>
    ordenados(seleccion.value[codigo]?.[area] ?? []) !== ordenados(guardada.value[codigo]?.[area] ?? []))
  || cambiaronRoles(codigo);
// roles: nombre con cuántos usuarios de la sucursal lo tienen; también los ya elegidos que no estén en la lista
const opcionesRoles = (codigo: string): Opcion[] => {
  const lista: Opcion[] = roles.value.map((r) => ({
    value: r.id_position,
    title: r.nombre,
    subtitle: r.usuarios === 1 ? "1 usuario" : `${r.usuarios} usuarios`,
  }));
  const ids = new Set(lista.map((o) => o.value));
  for (const r of notificaciones.value.find((x) => x.codigo === codigo)?.roles ?? []) {
    if (!ids.has(r.id_position)) lista.push({ value: r.id_position, title: r.nombre, subtitle: "rol inactivo" });
  }
  return lista;
};
const rolesGrupo = (codigo: string): GrupoLista[] => [{ key: "roles", title: "", items: opcionesRoles(codigo) }];
const nombreRol = (id: number) =>
  roles.value.find((r) => r.id_position === id)?.nombre
  ?? notificaciones.value.flatMap((n) => n.roles ?? []).find((r) => r.id_position === id)?.nombre
  ?? "Rol";

function aplicar(lista: Notificacion[]) {
  notificaciones.value = lista;
  const base: Record<string, Record<Area, number[]>> = {};
  const baseRoles: Record<string, number[]> = {};
  for (const n of lista) {
    base[n.codigo] = {
      ADM: n.destinatarios.filter((d) => d.area === "ADM").map((d) => d.id_user),
      OPE: n.destinatarios.filter((d) => d.area === "OPE").map((d) => d.id_user),
      USR: [...new Set(n.destinatarios.map((d) => d.id_user))],
    };
    baseRoles[n.codigo] = (n.roles ?? []).map((r) => r.id_position);
  }
  guardada.value = base;
  seleccion.value = JSON.parse(JSON.stringify(base));
  guardadaRoles.value = baseRoles;
  seleccionRoles.value = JSON.parse(JSON.stringify(baseRoles));
}

async function cargar() {
  cargando.value = true;
  error.value = "";
  try {
    const [config, lista, listaRoles] = await Promise.all([
      request<Notificacion>({ method: "get", url: import.meta.env.VITE_URL_MAIN + "notificacion_config" }),
      request<UsuarioOpcion>({ method: "get", url: import.meta.env.VITE_URL_MAIN + "notificacion_config_usuarios" }),
      request<RolOpcion>({ method: "get", url: import.meta.env.VITE_URL_MAIN + "notificacion_config_roles" }),
    ]);
    if (!config.estadoflag) {
      error.value = config.mensaje || CONNECTION_ERROR_MESSAGE;
      return;
    }
    usuarios.value = lista.estadoflag ? lista.data : [];
    roles.value = listaRoles.estadoflag ? listaRoles.data : [];
    aplicar(config.data);
  } finally {
    cargando.value = false;
  }
}

// guarda las áreas de la notificación (y sus roles, si se configura por rol)
async function guardar(n: Notificacion): Promise<boolean> {
  guardando.value = n.codigo;
  try {
    for (const area of areasDe()) {
      const usuariosArea = seleccion.value[n.codigo]?.[area] ?? [];
      if (ordenados(usuariosArea) === ordenados(guardada.value[n.codigo]?.[area] ?? [])) continue;
      const r = await request({
        method: "put",
        url: import.meta.env.VITE_URL_MAIN + "notificacion_config",
        data: { codigo: n.codigo, area, usuarios: usuariosArea },
      });
      if (!r.estadoflag) {
        void Swal.fire({ icon: "warning", text: r.mensaje || CONNECTION_ERROR_MESSAGE });
        return false;
      }
      guardada.value = { ...guardada.value, [n.codigo]: { ...guardada.value[n.codigo]!, [area]: [...usuariosArea] } };
    }
    if (cambiaronRoles(n.codigo)) {
      const rolesElegidos = seleccionRoles.value[n.codigo] ?? [];
      const r = await request({
        method: "put",
        url: import.meta.env.VITE_URL_MAIN + "notificacion_config_roles",
        data: { codigo: n.codigo, roles: rolesElegidos },
      });
      if (!r.estadoflag) {
        void Swal.fire({ icon: "warning", text: r.mensaje || CONNECTION_ERROR_MESSAGE });
        return false;
      }
      guardadaRoles.value = { ...guardadaRoles.value, [n.codigo]: [...rolesElegidos] };
    }
    notifySuccess(`Destinatarios de "${n.nombre}" guardados.`);
    return true;
  } finally {
    guardando.value = null;
  }
}

// Antes de cerrar la alerta abierta: si tiene cambios sin guardar, Guardar / Descartar / Cancelar.
// true = se puede cerrar
async function puedeCerrarAbierta(): Promise<boolean> {
  const actual = notificaciones.value.find((x) => x.codigo === abierta.value);
  if (actual && hayCambios(actual.codigo)) {
    const r = await Swal.fire({
      icon: "question",
      title: "¿Deseas guardar los cambios?",
      html: `Cambiaste los destinatarios de <b>${actual.nombre}</b> y aún no los guardas.`,
      showDenyButton: true,
      showCancelButton: true,
      confirmButtonText: "Guardar",
      denyButtonText: "Descartar",
      cancelButtonText: "Cancelar",
      reverseButtons: true,
    });
    if (r.isDismissed) return false;
    if (r.isConfirmed && !(await guardar(actual))) return false;
    if (r.isDenied) deshacer(actual);
  }
  return true;
}
// Abrir otra alerta (o cerrar la abierta)
async function alternar(n: Notificacion) {
  if (!(await puedeCerrarAbierta())) return;
  abierta.value = abierta.value === n.codigo ? null : n.codigo;
}
// Abrir otra sección (o cerrar la abierta): la alerta abierta se cierra con el mismo aviso
async function alternarModulo(codigo: string) {
  if (!(await puedeCerrarAbierta())) return;
  abierta.value = null;
  moduloAbierto.value = moduloAbierto.value === codigo ? null : codigo;
}
function deshacer(n: Notificacion) {
  seleccion.value = { ...seleccion.value, [n.codigo]: JSON.parse(JSON.stringify(guardada.value[n.codigo])) };
  seleccionRoles.value = { ...seleccionRoles.value, [n.codigo]: [...(guardadaRoles.value[n.codigo] ?? [])] };
}

onMounted(() => {
  appStore.mainTitle = "CONFIGURACIÓN DE NOTIFICACIONES";
  void cargar();
});
</script>

<template>
  <v-container
    fluid
    class="cfgn"
  >
    <!-- qué hace esta pantalla -->
    <div class="cfgn__banner">
      <span class="cfgn__banner-icon"><v-icon size="26">mdi-bell-ring-outline</v-icon></span>
      <p class="cfgn__banner-text">
        Elige quién recibe cada alerta: <b>por rol</b> (todos los usuarios de la sucursal con ese rol) o
        <b>por usuario</b> (abre el árbol Rol › Usuario y marca un rol completo o a cada persona). Les llega como aviso
        en ACO (en vivo o al entrar) y, cuando la alerta trae soporte, con <b>"Ver Soporte"</b> y <b>"Descargar"</b>.
      </p>
    </div>

    <div
      v-if="cargando"
      class="cfgn__estado"
    >
      <v-progress-circular
        indeterminate
        color="primary"
        size="28"
      />
      Cargando la configuración...
    </div>
    <v-alert
      v-else-if="error"
      type="warning"
      variant="tonal"
      class="mb-4"
    >
      {{ error }}
      <template #append>
        <v-btn
          variant="text"
          color="primary"
          @click="cargar"
        >
          Reintentar
        </v-btn>
      </template>
    </v-alert>

    <template v-else>
      <section
        v-for="m in MODULOS"
        :key="m.codigo"
        class="cfgn__modulo"
      >
        <!-- sección plegable: Ingresos / Pagos del instructivo / Pagos del Control de Gastos -->
        <button
          type="button"
          class="cfgn__modhead"
          :class="{ 'cfgn__modhead--cerrado': moduloAbierto !== m.codigo }"
          :aria-expanded="moduloAbierto === m.codigo"
          @click="alternarModulo(m.codigo)"
        >
          <v-icon size="26">
            {{ m.icono }}
          </v-icon>
          <span class="cfgn__modtitulo">{{ m.titulo }}</span>
          <span class="cfgn__modlinea" />
          <v-icon size="24">
            {{ moduloAbierto === m.codigo ? "mdi-chevron-up" : "mdi-chevron-down" }}
          </v-icon>
        </button>

        <v-expand-transition>
          <div v-show="moduloAbierto === m.codigo">
            <article
              v-for="n in porModulo(m.codigo)"
              :key="n.codigo"
              class="cfgn__card"
              :class="`cfgn__card--f${n.fase}`"
            >
              <button
                type="button"
                class="cfgn__head"
                :aria-expanded="abierta === n.codigo"
                @click="alternar(n)"
              >
                <span class="cfgn__fase">{{ n.fase }}</span>
                <span class="cfgn__headtext">
                  <span class="cfgn__nombre">{{ n.nombre }}</span>
                  <span
                    v-if="n.descripcion"
                    class="cfgn__desc"
                  >{{ n.descripcion }}</span>
                </span>
                <v-icon
                  size="24"
                  class="cfgn__chevron"
                >
                  {{ abierta === n.codigo ? "mdi-chevron-up" : "mdi-chevron-down" }}
                </v-icon>
              </button>

              <v-expand-transition>
                <div v-show="abierta === n.codigo">
                  <!-- por rol y por usuario (Aprobación de cotizaciones) -->
                  <div class="cfgn__areas">
                    <div class="cfgn__area">
                      <div class="cfgn__areahead">
                        <v-icon size="22">
                          mdi-badge-account-horizontal-outline
                        </v-icon>
                        Por rol
                      </div>
                      <SelectArbol
                        v-model="seleccionRoles[n.codigo]!"
                        :grupos="rolesGrupo(n.codigo)"
                        :disabled="!puedeModificar || guardando === n.codigo"
                        placeholder="Busca un rol..."
                        icon="mdi-badge-account-horizontal-outline"
                        buscar-placeholder="Buscar rol..."
                        sin-resultados="No hay roles con ese nombre"
                        nombre-plural="roles elegidos"
                      />
                      <p
                        v-if="!(seleccionRoles[n.codigo]?.length ?? 0)"
                        class="cfgn__vacio"
                      >
                        <v-icon size="18">
                          mdi-information-outline
                        </v-icon>
                        {{ esPermiso(n) ? "Ningún rol puede enviar solicitudes." : "Ningún rol recibe la alerta." }}
                      </p>
                      <p
                        v-else
                        class="cfgn__lista"
                      >
                        {{ esPermiso(n) ? "Pueden enviar" : "La reciben" }} todos los usuarios de la sucursal con: {{ (seleccionRoles[n.codigo] ?? []).map(nombreRol).join(", ") }}
                      </p>
                    </div>
                    <div class="cfgn__area">
                      <div class="cfgn__areahead">
                        <v-icon size="22">
                          mdi-account-outline
                        </v-icon>
                        Por usuario
                      </div>
                      <SelectArbol
                        v-model="seleccion[n.codigo]!.USR"
                        :grupos="arbolDe(n.codigo, 'USR')"
                        :disabled="!puedeModificar || guardando === n.codigo"
                        placeholder="Busca un usuario..."
                        icon="mdi-account-multiple-outline"
                        buscar-placeholder="Buscar rol, usuario o correo..."
                        sin-resultados="No hay usuarios con ese texto en la sucursal"
                        nombre-plural="usuarios elegidos"
                      />
                      <p
                        v-if="!(seleccion[n.codigo]?.USR?.length ?? 0)"
                        class="cfgn__vacio"
                      >
                        <v-icon size="18">
                          mdi-information-outline
                        </v-icon>
                        Ningún usuario elegido.
                      </p>
                      <p
                        v-else
                        class="cfgn__lista"
                      >
                        {{ (seleccion[n.codigo]?.USR ?? []).map(nombreDe).join(", ") }}
                      </p>
                    </div>
                  </div>
                  <v-alert
                    v-if="n.automatico"
                    type="info"
                    variant="tonal"
                    density="compact"
                    icon="mdi-account-check-outline"
                    class="cfgn__auto"
                  >
                    Además, siempre la recibe: <b>{{ n.automatico }}</b>.
                  </v-alert>

                  <footer
                    v-if="puedeModificar"
                    class="cfgn__foot"
                  >
                    <v-btn
                      v-if="hayCambios(n.codigo)"
                      variant="text"
                      :disabled="guardando === n.codigo"
                      @click="deshacer(n)"
                    >
                      Deshacer
                    </v-btn>
                    <v-btn
                      color="primary"
                      variant="flat"
                      prepend-icon="mdi-content-save-outline"
                      class="cfgn__guardar"
                      :block="smAndDown"
                      :disabled="!hayCambios(n.codigo)"
                      :loading="guardando === n.codigo"
                      @click="guardar(n)"
                    >
                      Guardar
                    </v-btn>
                  </footer>
                </div>
              </v-expand-transition>
            </article>
          </div>
        </v-expand-transition>
      </section>
    </template>
  </v-container>
</template>

<style scoped>
.cfgn {
  max-width: 1280px;
  --cfgn-azul: #1e5bd8;
  --cfgn-verde: #2e9e4f;
}
.cfgn__banner {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 20px;
  margin-bottom: 18px;
  border-radius: 16px;
  background: linear-gradient(90deg, #eef4ff 0%, #dfeafe 100%);
  color: #1f2d4d;
}
.cfgn__banner-icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background: #fff;
  color: var(--cfgn-azul);
}
.cfgn__banner-text {
  margin: 0;
}
.cfgn__estado {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 24px 0;
  color: #475569;
}
.cfgn__modulo {
  margin-bottom: 18px;
}
.cfgn__modhead {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 10px 4px;
  color: #0b2a5b;
  text-align: left;
}
.cfgn__modhead--cerrado {
  padding: 14px 18px;
  border-radius: 14px;
  background: #e8f0fd;
}
.cfgn__modtitulo {
  font-size: 1.25rem;
  font-weight: 800;
  white-space: nowrap;
}
.cfgn__modlinea {
  flex: 1;
  height: 2px;
  background: #c9d8f3;
}
.cfgn__modhead--cerrado .cfgn__modlinea {
  background: transparent;
}
.cfgn__card {
  --cfgn-tono: var(--cfgn-azul);
  --cfgn-suave: #eaf1fd;
  margin-bottom: 14px;
  border: 1px solid #e1e8f3;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 2px 10px rgb(15 35 80 / 6%);
}
.cfgn__card--f2 {
  --cfgn-tono: var(--cfgn-verde);
  --cfgn-suave: #e7f6ea;
}
.cfgn__head {
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  padding: 16px 20px;
  text-align: left;
}
.cfgn__fase {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: var(--cfgn-tono);
  color: #fff;
  font-size: 1.3rem;
  font-weight: 800;
}
.cfgn__headtext {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}
.cfgn__nombre {
  font-size: 1.1rem;
  font-weight: 800;
  color: #0f172a;
}
.cfgn__desc {
  color: #475569;
}
.cfgn__chevron {
  color: #0b2a5b;
}
.cfgn__areas {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  padding: 0 20px;
}
.cfgn__areahead {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-radius: 12px 12px 0 0;
  background: var(--cfgn-suave);
  color: var(--cfgn-tono);
  font-weight: 700;
}
.cfgn__vacio,
.cfgn__lista {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 8px 2px 0;
  font-size: 0.9rem;
  color: #475569;
}
.cfgn__auto {
  margin: 14px 20px 0;
}
.cfgn__foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 14px 20px 18px;
}
.cfgn__guardar {
  min-width: 140px;
  border-radius: 10px;
  text-transform: none;
  letter-spacing: 0;
  font-weight: 700;
}
@media (max-width: 959px) {
  .cfgn__areas {
    grid-template-columns: 1fr;
    padding: 0 14px;
  }
  .cfgn__head {
    padding: 14px;
  }
  .cfgn__modtitulo {
    font-size: 1.05rem;
    white-space: normal;
  }
  .cfgn__auto {
    margin: 14px 14px 0;
  }
  .cfgn__foot {
    padding: 14px;
  }
}
</style>
