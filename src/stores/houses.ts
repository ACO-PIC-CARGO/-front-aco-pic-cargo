import { defineStore } from "pinia";
import { computed, ref } from "vue";
import Swal from "sweetalert2";
import axios from "@/api/http";
import router from "@/router";
import { useAppStore } from "@/stores/app";
import type { ApiResponse } from "@/types/api";
import type { FilaConIdRaiz, FilaRaiz, FiltroExpedientesRaiz, HouseCopiaRaiz, RegistroBitacoraRaiz, TipoEmbarqueRaiz } from "@/types/app";
import type { ComentarioEstadoHouse, TipoContenedor } from "@/types/catalogos";
import type { HouseListado, Numerico } from "@/types/cotizacion";
import type {
  BitacoraLinealHouse,
  ComentarioHouseFila,
  FacturaFiscal,
  FiltroHouseConsulta,
  HouseDetalle,
  HouseFacturable,
  HouseNotice,
  HouseNoticePreview,
  NotificacionHouse,
} from "@/types/operaciones";
import { localDateAtAppLoad } from "@/utils/appLoad";
import { showRejectedResponse } from "@/utils/rejectedResponse";
import { sessionBranchId } from "@/utils/sesion";
import { hasFailed, request } from "@/utils/request";
import { emptyHouseFilter, houseListParams } from "@/components/HouseFile/houseListFilters";
import { recargarPagina } from "@/utils/recargarPagina";

export const useHousesStore = defineStore("houses", () => {
  const listHouse = ref<HouseListado[]>([]);
  const house = ref<HouseDetalle>({});
  const lstFacturasFiscales = ref<FacturaFiscal[]>([]);
  const ListadoNotificacionesHouse = ref<NotificacionHouse[]>([]);

  async function getListadoNotificacionesHouse(params: Record<string, unknown>): Promise<void> {
    await axios<ApiResponse<NotificacionHouse[]>>({
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + "listar_notificaciones_house",
      params,
      headers: { "Content-Type": "application/json" },
    })
      .then((response) => {
        const data = response.data;
        ListadoNotificacionesHouse.value = data.estadoflag && Array.isArray(data.data) ? data.data : [];
        if (!data.estadoflag) showRejectedResponse(data);
      })
      .catch((error) => {
        console.error(error);
      });
  }

  async function verHouse(filtros: FiltroHouseConsulta): Promise<void> {
    const response = await request<HouseDetalle>({
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + "house_ver",
      params: { id: filtros.id },
    });
    if (response.estadoflag) house.value = response.data[0]!;
    else if (response.tipomensaje !== "TMSGERR") house.value = {};
  }

  async function setConfirmarTelex(data: Record<string, unknown>): Promise<void> {
    await axios
      .put<ApiResponse>(import.meta.env.VITE_URL_MAIN + `houses_confirmar_telex`, data, {
        // @ts-expect-error the header goes in as a request option.
        "Content-Type": "application/json",
      })
      .then(function (response) {
        const data = response.data;
        if (data.estadoflag) {
          Swal.fire({
            icon: "success",
            text: data.mensaje,
          });
        }
      })
      .catch(function (error) {
        console.error(error);
      });
  }

  async function guardarCarpetaHouse(data: Record<string, unknown>): Promise<void> {
    await request({
      method: "put",
      url: import.meta.env.VITE_URL_MAIN + "crear-carpeta-house",
      headers: { "Content-Type": "application/json" },
      data,
    });
  }
  async function listarHouse(filtro: FiltroExpedientesRaiz): Promise<void> {
    const response = await request<HouseListado>({
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + "listado_houses",
      params: houseListParams(filtro),
    });
    listHouse.value = response.estadoflag ? response.data : [];
    if (hasFailed(response)) Swal.fire({ icon: "error", text: response.mensaje });
  }

  async function getCargarHouse(): Promise<void> {
    const config = {
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + `cargar_house?id_branch=${sessionBranchId()}`,

      headers: {
        "Content-Type": "application/json",
      },
    };
    await axios<ApiResponse<HouseListado[] | undefined>>(config)
      .then(function (response) {
        const data = response.data;

        listHouse.value = data.data ? data.data : [];
      })
      .catch(function (error) {
        console.error(error);
      });
  }
  // Comentarios del house (pantalla del house, debajo de Datos de Aduana); el máster también los lista
  function listarComentariosHouse(idHouse: number): Promise<ApiResponse<ComentarioHouseFila[]>> {
    return request<ComentarioHouseFila>({ method: "get", url: "listar_comentarios_house", params: { id_house: idHouse } });
  }
  function guardarComentarioHouse(data: { id_house: number; id_entities: number | null; fecha: string; comentario: string }): Promise<ApiResponse> {
    return request({ method: "post", url: "insertComentarioHouse", data });
  }
  async function insertComentarioHouse(dataObj: Record<string, unknown> = {}): Promise<void> {
    const config = {
      method: "post",
      url: import.meta.env.VITE_URL_MAIN + `insertComentarioHouse`,
      headers: {
        "Content-Type": "application/json",
      },
      data: dataObj,
    };

    await axios<ApiResponse>(config)
      .then(function (response) {
        sessionStorage.setItem("auth-token", response.data.token!);

        const res = response.data;
        if (res.status == "401") {
          Swal.fire({
            icon: "error",
            text: res.mensaje,
            allowOutsideClick: false,
            allowEscapeKey: false,
            allowEnterKey: false,
          }).then((resSwal) => {
            if (resSwal.isConfirmed && res.status == "401") {
              router.push({ name: "Login" });
              setTimeout(() => {
                recargarPagina();
              }, 10);
            }
          });
        } else {
          Swal.fire({
            icon: res.estadoflag ? "success" : "error",
            text: res.mensaje,
          });
        }
      })
      .catch(function (error) {
        console.error(error);
      });
  }
  async function deleteHouse(data: Record<string, unknown>): Promise<boolean> {
    const response = await request({ method: "put", url: import.meta.env.VITE_URL_MAIN + "setHouseDelete", data });
    if (!response.estadoflag) {
      Swal.fire({ icon: "warning", text: response.mensaje });
      return false;
    }
    const masterId = house.value.id == data.id ? house.value.id_master : copy_house.value?.id_master;
    Swal.fire({ icon: "success", text: response.mensaje, allowEnterKey: false, allowEscapeKey: false, allowOutsideClick: false }).then(
      () => {
        const ruta = router.currentRoute.value.name;
        if (ruta === "controlHouseEditar" || ruta === "controlHouseVer") {
          router.push({ name: "controlMasterEditar", params: { id: masterId } });
        } else if (ruta === "controlMasterEditar") {
          recargarPagina();
        }
      },
    );
    return true;
  }

  function sendArrivalNotice(houseId: number, notice: HouseNotice, accountIds: number[], fecha: string | null = null): Promise<ApiResponse> {
    return request({
      method: "post",
      url: import.meta.env.VITE_URL_MAIN + "sendNotificacionHouse",
      data: { id: houseId, notificacion: notice, cuentasBancarias: accountIds, fecha },
    });
  }

  function previewArrivalNotice(
    houseId: number,
    notice: HouseNotice,
    accountIds: number[],
    fecha: string | null = null,
  ): Promise<ApiResponse<HouseNoticePreview[]>> {
    return request<HouseNoticePreview>({
      method: "post",
      url: import.meta.env.VITE_URL_MAIN + "previewNotificacionHouse",
      data: { id: houseId, notificacion: notice, cuentasBancarias: accountIds, fecha },
    });
  }

  function updateHouseNotificationData(houseId: number, data: Record<string, unknown>): Promise<ApiResponse> {
    return request({
      method: "put",
      url: "house_actualizar_notificacion",
      data: { id_house: houseId, ...data },
    });
  }

  async function getFacturasFiscales(houseFacturable: HouseFacturable = {}): Promise<void> {
    lstFacturasFiscales.value = [];

    const config = {
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + `getFacturasFiscales`,
      params: {
        id_house: houseFacturable.id_house,
        id_correlativo: houseFacturable.id_correlativo,
      },
      headers: {
        "Content-Type": "application/json",
      },
    };

    await axios<ApiResponse<FacturaFiscal[]>>(config)
      .then(function (response) {
        sessionStorage.setItem("auth-token", response.data.token!);

        if (response.data.estadoflag) {
          lstFacturasFiscales.value = response.data.data;
        } else {
          lstFacturasFiscales.value = [];
        }
      })
      .catch(function (error) {
        console.error(error);
      });
  }

  const copy_house = ref<HouseCopiaRaiz>(null as unknown as HouseCopiaRaiz);
  const modalServices_manualMode = ref(false);
  const itemsColoaders = ref<FilaRaiz[]>([]);
  const itemsBitacoraLineal = ref<BitacoraLinealHouse[]>([]);
  const itemsBitacora = ref<RegistroBitacoraRaiz[]>([]);
  const itemsHouseContainers = ref<FilaConIdRaiz[] | null>([]);
  const itemsComentariosPredefinidos = ref<ComentarioEstadoHouse[]>([]);
  const house_id_trasnport = ref<TipoEmbarqueRaiz | Numerico>("");
  const house_sentido = ref<Numerico>("");
  const house_incoterms = ref<Numerico>("");
  const house_origen = ref<Numerico>("");
  const telexconfirmado = ref<boolean | undefined>(false);
  const fechaconfirmaciontelex = ref<string | null | undefined>("");
  const house_destino = ref<Numerico>("");
  const house_id_containers = ref<TipoContenedor>("" as unknown as TipoContenedor);
  const house_cantidad = ref<Numerico>("");
  const house_id = ref<Numerico>("");
  const house_id_agente = ref<Numerico>("");
  const house_id_consigner_real = ref<Numerico>("");
  const house_id_notify = ref<Numerico>("");
  const house_id_airlines = ref<Numerico>("");
  const house_id_coloader = ref<Numerico>("");
  const house_id_naviera = ref<Numerico>("");
  const house_id_motonave = ref<Numerico>("");
  const house_viaje = ref<Numerico>("");
  const house_bultos = ref<Numerico>("");
  const house_peso = ref<Numerico>("");
  const house_volumen = ref<Numerico>("");
  const house_id_condicion = ref<Numerico>("");
  const house_id_coins = ref<Numerico>("");
  const house_blmaster = ref<Numerico>("");
  const url_onedrive = ref<Numerico>("");
  const house_master = ref<Numerico>("");
  const house_master_expediente = ref<Numerico>("");
  const house_nro_declaracion_aduana = ref<Numerico>("");
  const house_canal_aduana = ref<Numerico>("");
  const house_filtrarData = ref(false);
  const house_filtro = ref<FiltroExpedientesRaiz>(emptyHouseFilter());
  const dataHouse_transporte = ref<Numerico>("");
  const bitacora_id_bitacora = ref<Numerico>("");
  const bitacora_comentario_predefinido = ref<ComentarioEstadoHouse>("" as unknown as ComentarioEstadoHouse);
  const bitacora_comentario = ref<Numerico>("");
  const bitacora_comentario_flag = ref(false);
  const bitacora_fecha = ref(localDateAtAppLoad);
  const bitacora_visible_cliente = ref(true);
  const house_enlace_tracking = ref("");
  const house_monto = ref<Numerico>();
  const house_cotizacion = ref<Numerico>();
  const house_id_vendedor = ref<Numerico>();
  const house_id_pricing = ref<Numerico>();
  const house_nro_containers = ref<Numerico>();
  const house_nro_precinto = ref<Numerico>();
  const id_master = ref<Numerico>();
  const house_cotizacionaduana = ref<Numerico>();

  const itemsColoadersGetter = computed(() => itemsColoaders.value);
  const itemsBitacoraLinealGetter = computed(() => itemsBitacoraLineal.value);
  const itemsBitacoraGetter = computed(() => itemsBitacora.value);
  const itemsHouseContainersGetter = computed(() => itemsHouseContainers.value);
  const itemsComentariosPredefinidosGetter = computed(() => itemsComentariosPredefinidos.value);

  function _setColoaders(dataColoaders: FilaRaiz[]): void {
    itemsColoaders.value = dataColoaders;
  }

  function _setBitacoraLineal(data: BitacoraLinealHouse[]): void {
    itemsBitacoraLineal.value = data;
  }

  function _setItemsBitacora(data: RegistroBitacoraRaiz[]): void {
    itemsBitacora.value = data;
  }

  function _setItemsHouseContainers(data: FilaConIdRaiz[] | null): void {
    itemsHouseContainers.value = data;
  }

  function _setItemsComentariosPredefinidos(data: ComentarioEstadoHouse[]): void {
    itemsComentariosPredefinidos.value = data;
  }

  async function _getColoaders(): Promise<void> {
    const data = JSON.stringify({
      id_role: 17,
      id_branch: sessionBranchId(),
    });
    const config = {
      method: "post",
      url: import.meta.env.VITE_URL_MAIN + "getEntitiesList",
      headers: {
        "Content-Type": "application/json",
      },
      data: data,
    };
    await axios<ApiResponse<FilaRaiz[]>>(config)
      .then(function (response) {
        _setColoaders(response.data.data);
      })
      .catch(function (error) {
        console.error(error);
      });
  }

  async function _getBitacoraLineal(data: FilaRaiz): Promise<void> {
    const config = {
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + "getBitacoraLineal",
      headers: {
        "Content-Type": "application/json",
      },
      params: data,
    };
    await axios<ApiResponse<BitacoraLinealHouse[]>>(config)
      .then(function (response) {
        _setBitacoraLineal(response.data.data);
      })
      .catch(function (error) {
        console.error(error);
      });
  }

  async function _getHouseBitacora(): Promise<void> {
    const appStore = useAppStore();
    const data = {
      id: appStore.house_Id_get,
      id_branch: sessionBranchId(),
    };
    const config = {
      method: "post",
      url: import.meta.env.VITE_URL_MAIN + "getHouseBitacora",
      headers: {
        "Content-Type": "application/json",
      },
      data: data,
    };
    await axios<ApiResponse<RegistroBitacoraRaiz[]>>(config)
      .then(function (response) {
        _setItemsBitacora(response.data.estadoflag ? response.data.data : []);
      })
      .catch(function (error) {
        console.error(error);
      });
  }

  async function _getHouseContainers(data?: FilaRaiz): Promise<void> {
    const config = {
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + "getHouseContainers",
      headers: {
        "Content-Type": "application/json",
      },
      params: data,
    };
    await axios<ApiResponse<FilaConIdRaiz[] | null>>(config)
      .then(function (response) {
        _setItemsHouseContainers(response.data.data);
      })
      .catch(function (error) {
        console.error(error);
      });
  }

  async function _getComentariosPredefinidos(): Promise<void> {
    const config = {
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + `getComentariosPredefinidos?id_branch=${sessionBranchId()}`,
      headers: {
        "Content-Type": "application/json",
      },
    };
    await axios<ApiResponse<ComentarioEstadoHouse[]>>(config)
      .then(function (response) {
        sessionStorage.setItem("auth-token", response.data.token!);
        if (response.data.estadoflag) {
          _setItemsComentariosPredefinidos(response.data.data);
        } else {
          _setItemsComentariosPredefinidos([]);
        }
      })
      .catch(function (error) {
        console.error(error);
      });
  }

  return {
    listHouse,
    house,
    lstFacturasFiscales,
    ListadoNotificacionesHouse,
    getListadoNotificacionesHouse,
    verHouse,
    setConfirmarTelex,
    guardarCarpetaHouse,
    listarHouse,
    getCargarHouse,
    insertComentarioHouse,
    listarComentariosHouse,
    guardarComentarioHouse,
    deleteHouse,
    sendArrivalNotice,
    previewArrivalNotice,
    updateHouseNotificationData,
    getFacturasFiscales,
    copy_house,
    modalServices_manualMode,
    itemsColoaders,
    itemsBitacoraLineal,
    itemsBitacora,
    itemsHouseContainers,
    itemsComentariosPredefinidos,
    house_id_trasnport,
    house_sentido,
    house_incoterms,
    house_origen,
    telexconfirmado,
    fechaconfirmaciontelex,
    house_destino,
    house_id_containers,
    house_cantidad,
    house_id,
    house_id_agente,
    house_id_consigner_real,
    house_id_notify,
    house_id_airlines,
    house_id_coloader,
    house_id_naviera,
    house_id_motonave,
    house_viaje,
    house_bultos,
    house_peso,
    house_volumen,
    house_id_condicion,
    house_id_coins,
    house_blmaster,
    url_onedrive,
    house_master,
    house_master_expediente,
    house_nro_declaracion_aduana,
    house_canal_aduana,
    house_filtrarData,
    house_filtro,
    dataHouse_transporte,
    bitacora_id_bitacora,
    bitacora_comentario_predefinido,
    bitacora_comentario,
    bitacora_comentario_flag,
    bitacora_fecha,
    bitacora_visible_cliente,
    house_enlace_tracking,
    house_monto,
    house_cotizacion,
    house_id_vendedor,
    house_id_pricing,
    house_nro_containers,
    house_nro_precinto,
    id_master,
    house_cotizacionaduana,
    itemsColoadersGetter,
    itemsBitacoraLinealGetter,
    itemsBitacoraGetter,
    itemsHouseContainersGetter,
    itemsComentariosPredefinidosGetter,
    _setColoaders,
    _setBitacoraLineal,
    _setItemsBitacora,
    _setItemsHouseContainers,
    _setItemsComentariosPredefinidos,
    _getColoaders,
    _getBitacoraLineal,
    _getHouseBitacora,
    _getHouseContainers,
    _getComentariosPredefinidos,
  };
});
