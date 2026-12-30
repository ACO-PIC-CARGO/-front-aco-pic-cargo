import { createRouter, createWebHistory, type RouteLocationNormalized } from "vue-router";
import permissionGuard from "./permissionGuard";
import planAccessGuard from "./planAccessGuard";
import resetSessionOnLogin from "./resetSessionOnLogin";
import resetMainTitle from "./resetMainTitle";
import resumeSessionGuard from "./resumeSessionGuard";
import signedInGuard from "./signedInGuard";
import trafficHouseGuard from "./trafficHouseGuard";
import newVersionGuard from "./newVersionGuard";

const BillingHistory = () => import("../views/BillingHistory/BillingHistory.vue");

const routes = [
  {
    path: "/",
    name: "Login",
    component: () => import("../views/LoginView.vue"),
  },
  {
    path: "/registro_empresa",
    name: "RegistroEmpresa",
    component: () =>
      import("../views/FolderEnterprise/RegistroNuevaEmpresa.vue"),
  },
  {
    path: "/planes",
    name: "Planes",
    component: () => import("../views/Planes/PlanesView.vue"),
  },
  {
    path: "/terminos",
    name: "LegalTerms",
    component: () => import("../views/Legal/LegalPage.vue"),
    props: { page: "terminos" },
    meta: { scrollToTop: true },
  },
  {
    path: "/privacidad",
    name: "LegalPrivacy",
    component: () => import("../views/Legal/LegalPage.vue"),
    props: { page: "privacidad" },
    meta: { scrollToTop: true },
  },
  {
    path: "/reembolsos",
    name: "LegalRefunds",
    component: () => import("../views/Legal/LegalPage.vue"),
    props: { page: "reembolsos" },
    meta: { scrollToTop: true },
  },

  {
    path: "/home",
    meta: { requiresAuth: true },
    component: () => import("../views/dashboard/DashboardMain.vue"),
    children: [
      {
        path: "",
        redirect: "/home/main",
        name:"Home"
      },
      {
        path: "main",
        name: "Main",
        component: () => import("../views/dashboard/DashboardHome.vue"),
      },
      {
        path: "main/configuracion_inicial",
        name: "ConfiguracionInicial",
        component: () =>
          import("../views/FolderEnterprise/ConfiguracionInicial.vue"),
      },

      {
        path: "folderEntities/list/:id_role",
        name: "listEntitie",
        component: () => import("../views/folderEntities/ListEntities.vue"),
      },
      {
        path: "folderEntities/listado-proveedores",
        name: "listProveedor",
        component: () =>
          import("../views/folderEntities/Proveedor/ListProveedor.vue"),
      },
      {
        path: "folderEntities/nuevo-proveedor",
        name: "nuevoProveedor",
        meta: { menuRoute: "listProveedor" },
        component: () =>
          import("@/views/folderEntities/Proveedor/NuevoProveedor.vue"),
      },
      {
        path: "folderEntities/carga-masiva-proveedores",
        name: "cargaMasivaProveedores",
        meta: { menuRoute: "listProveedor" },
        component: () =>
          import("@/views/folderEntities/Proveedor/CargaMasivaProveedor.vue"),
      },
      {
        path: "folderEntities/ver-proveedor/:id",
        name: "verProveedor",
        meta: { menuRoute: "listProveedor" },
        component: () =>
          import("@/views/folderEntities/Proveedor/VerProveedor.vue"),
      },
      {
        path: "folderEntities/editar-proveedor/:id",
        name: "editarProveedor",
        meta: { menuRoute: "listProveedor" },
        component: () =>
          import("@/views/folderEntities/Proveedor/EditarProveedor.vue"),
      },
      {
        path: "folderEntities/listado-cliente",
        name: "listClientes",
        component: () =>
          import("../views/folderEntities/Cliente/ListCliente.vue"),
      },
      {
        path: "folderEntities/nuevo-cliente",
        name: "nuevoClientes",
        meta: { menuRoute: "listClientes" },
        component: () =>
          import("../views/folderEntities/Cliente/NuevoCliente.vue"),
      },
      {
        path: "folderEntities/carga-masiva-clientes",
        name: "cargaMasivaClientes",
        meta: { menuRoute: "listClientes" },
        component: () =>
          import("@/views/folderEntities/Cliente/CargaMasivaCliente.vue"),
      },
      {
        path: "folderEntities/ver-cliente/:id",
        name: "verCliente",
        meta: { menuRoute: "listClientes" },
        component: () =>
          import("../views/folderEntities/Cliente/VerCliente.vue"),
      },
      {
        path: "folderEntities/editar-cliente/:id",
        name: "editarCliente",
        meta: { menuRoute: "listClientes" },
        component: () =>
          import("../views/folderEntities/Cliente/EditarCliente.vue"),
      },
      {
        path: "folderEntities/list-personal-rol",
        name: "listPersonaRol",
        component: () => import("../views/Security/RolPersona/ListPersonaRol.vue"),
      },
      {
        path: "folderEntities/control/:id_role",
        name: "controlEntitie",
        component: () => import("../views/folderEntities/ControlEntities.vue"),
      },
      {
        path: "folderEntities/control/edit/:id",
        name: "controlEntitieEdit",
        component: () => import("../views/folderEntities/ControlEntities.vue"),
      },
      {
        path: "folderMaster/list",
        name: "listMaster",
        component: () => import("../views/folderMaster/ListMaster.vue"),
      },
      {
        path: "folderMaster/control",
        name: "controlMaster",
        meta: { menuRoute: "listMaster" },
        component: () => import("../views/folderMaster/ControlMaster.vue"),
      },
      {
        path: "folderMaster/control/editar/:id",
        name: "controlMasterEditar",
        meta: { menuRoute: "listMaster" },
        component: () => import("../views/folderMaster/ControlMaster.vue"),
      },
      {
        path: "folderMaster/control/ver/:id",
        name: "controlMasterVer",
        meta: { menuRoute: "listMaster" },
        component: () => import("../views/folderMaster/ControlMaster.vue"),
      },
      {
        path: "folderMaster/control/:id",
        name: "controlMasterId",
        meta: { menuRoute: "listMaster" },
        component: () => import("../views/folderMaster/ControlMaster.vue"),
      },
      {
        path: "folderMaster/control/:id/:params",
        name: "controlMasterParams",
        meta: { menuRoute: "listMaster" },
        component: () => import("../views/folderMaster/ControlMaster.vue"),
      },
      {
        path: "folderHouse/list",
        name: "listHouse",
        component: () => import("../views/folderHouse/ListHouse.vue"),
      },
      {
        path: "folderHouse/control",
        name: "controlHouse",
        meta: { menuRoute: "listHouse" },
        component: () => import("../views/folderHouse/ControlHouse.vue"),
      },
      {
        path: "configuracion/plantillas_correo_aduana",
        name: "houseCustomsEmailTemplate",
        component: () => import("../views/folderHouse/PlantillasCorreoAduana.vue"),
      },
      {
        path: "folderHouse/confAvisoLlegada",
        name: "confAvisoLlegada",
        component: () => import("../views/folderHouse/ConfiguracionAvisoLlegada.vue"),
      },
      {
        path: "folderHouse/control/editar/:id/:activar?",
        name: "controlHouseEditar",
        meta: { menuRoute: "listHouse" },
        component: () => import("../views/folderHouse/VerHouse.vue"),
      },
      {
        path: "folderHouse/control/ver/:id",
        name: "controlHouseVer",
        meta: { menuRoute: "listHouse" },
        component: () => import("../views/folderHouse/VerHouse.vue"),
      },
      {
        path: "folderTraffic/list",
        name: "lstTraffic",
        component: () => import("../views/folderTraffic/ListTraffic.vue"),
      },
      {
        path: "folderTraffic/ver/:id",
        name: "trafficVer",
        meta: { menuRoute: "lstTraffic", permissionScreen: "lstTraffic" },
        component: () => import("../views/folderTraffic/TrafficFile.vue"),
      },
      {
        path: "folderTraffic/editar/:id/:activar?",
        name: "trafficEditar",
        meta: { menuRoute: "lstTraffic", permissionScreen: "lstTraffic" },
        component: () => import("../views/folderTraffic/TrafficFile.vue"),
      },
      {
        path: "folderHouse/control/:id",
        name: "controlHouseId",
        meta: { menuRoute: "listHouse" },
        component: () => import("../views/folderHouse/ControlHouse.vue"),
      },
      {
        path: "folderReports/list",
        name: "reportsControlFile",
        component: () => import("../views/folderReports/ReportsControlFileView.vue"),
      },
      {
        // GERENCIA > REPORTES > ALERTAS ENVIADAS: enviado / mostrado (con imagen) / acción de cada aviso emergente
        path: "gerencia/alertas-enviadas",
        name: "alertasRegistro",
        component: () => import("../views/Gerencia/AlertasRegistro.vue"),
      },
      {
        // Mis alertas (final del menú lateral): la misma pantalla, solo con las del usuario que inició sesión
        path: "mis-alertas",
        name: "misAlertas",
        props: { soloMias: true },
        component: () => import("../views/Gerencia/AlertasRegistro.vue"),
      },
      {
        path: "folderReports/traffic",
        name: "reportsTraffic",
        component: () => import("../views/folderTraffic/ReportTrafficView.vue"),
      },
      {
        path: "folderReports/listDetails",
        name: "reportsControlFileDetails",
        component: () => import("../views/folderReports/ReportsControlFileDetailsView.vue"),
      },
      {
        path: "folderBilling/billControlGastos/:id_house",
        name: "billControlGastos",
        meta: { menuRoute: "listControlGastos" },
        component: () => import("../views/folderBilling/BillControlGastos.vue"),
      },
      {
        path: "folderBilling/billControlGastos/view/:id_house/:id_control/:id_orders/:code",
        name: "billControlGastosControl",
        meta: { menuRoute: "listControlGastos" },
        component: () => import("../views/folderBilling/BillControlGastos.vue"),
      },
      {
        path: "folderBilling/listControlGastos",
        name: "listControlGastos",
        component: () => import("../views/folderBilling/ListControlGastos.vue"),
      },
      // {
      //   path: "folderBilling/editControlGastos/view/:code_master/:id_branch",
      //   name: "editControlGasto",
      //   component: () => import("../views/folderBilling/frmControlGastos.vue"),
      // },
      {
        path: "folderBilling/editControlGastos/view/:id/:id_branch",
        name: "editControlGasto",
        meta: { menuRoute: "listControlGastos" },
        component: () => import("../views/folderBilling/FrmControlGastos.vue"),
      },
      {
        path: "folderBilling/verControlGastos/view/:id/:id_branch",
        name: "verControlGasto",
        meta: { menuRoute: "listControlGastos" },
        component: () => import("../views/folderBilling/FrmControlGastosVer.vue"),
      },
      {
        path: "folderRequest/controlRequest",
        name: "controlRequest",
        component: () => import("../views/requests/ControlRequestView.vue"),
      },
      {
        path: "folderRequest/debstopay",
        name: "debstopay",
        component: () => import("../views/requests/ReportDebstoPayView.vue"),
      },
      {
        path: "folderRequest/controlPaymentFile",
        name: "controlPaymentFile",
        component: () => import("../views/requests/ControlPaymentFileView.vue"),
      },
      {
        path: "folderRequest/accountsReceivable",
        name: "accountsreceivable",
        component: () => import("../views/requests/AccountsReceivableView.vue"),
      },
      {
        path: "folderRequest/checkDebs",
        name: "checkDebs",
        component: () => import("../views/requests/CheckDebsView.vue"),
      },
      {
        path: "folderRequest/cashflow",
        name: "cashFlow",
        component: () => import("../views/requests/CashFlowView.vue"),
      },
      {
        path: "folderModulesPays/controlAccountPays",
        name: "controlAccountPays",
        component: () => import("../views/folderModulesPays/ModuleAccountPaysView.vue"),
      },
      {
        path: "folderModulesPays/addmodulesAccountPays",
        name: "addAccountPays",
        meta: { menuRoute: "controlAccountPays" },
        component: () => import("../views/folderModulesPays/ControlAccountPaysNewView.vue"),
      },

      {
        path: "folderModulesPays/moduleAccountReceivable",
        name: "moduleAccountReceivable",
        component: () => import("../views/folderModulesPays/ModuleAccountReceivableView.vue"),
      },
      {
        path: "folderModulesPays/regularizarProformace",
        name: "controlRegulizarPro",
        component: () => import("../views/folderModulesPays/RegularizarProformaceView.vue"),
      },
      {
        path: "folderModulesPays/viewAccountPays/:id",
        name: "viewAccountPays",
        meta: { menuRoute: "controlAccountPays" },
        component: () => import("../views/folderModulesPays/ControlAccountPaysDetailView.vue"),
      },
      {
        path: "folderModulesPays/EditAccountPays/:id",
        name: "EditAccountPays",
        meta: { menuRoute: "controlAccountPays" },
        component: () => import("../views/folderModulesPays/ControlAccountPaysEditView.vue"),
      },
      {
        path: "folderModulesPays/lstProyeccion",
        name: "lstProyeccionCXP",
        component: () =>
          import("../views/folderProyeccion/ListProyeccionCXPView.vue"),
      },
      {
        path: "folderModulesPays/nuevaProyeccion",
        name: "nuevaProyeccionCXP",
        meta: { menuRoute: "lstProyeccionCXP" },
        component: () =>
          import("../views/folderProyeccion/NuevaProyeccionCXPView.vue"),
      },
      {
        path: "folderModulesPays/verProyeccion/:id",
        name: "verProyeccion",
        meta: { menuRoute: "lstProyeccionCXP" },
        component: () => import("../views/folderProyeccion/VerProyeccionView.vue"),
      },
      {
        path: "folderModulesPays/editarProyeccion/:id",
        name: "editarProyeccion",
        meta: { menuRoute: "lstProyeccionCXP" },
        component: () => import("../views/folderProyeccion/EditarProyeccionView.vue"),
      },

      {
        path: "viewAccountPaysCxC/controlAccountReceivable",
        name: "controlAccountReceivable",
        meta: { menuRoute: "moduleAccountReceivable" },
        component: () => import("../views/folderModulesPays/ControlAccountReceivableView.vue"),
      },
      {
        path: "viewAccountPaysCxC/:id",
        name: "viewAccountPaysCxC",
        meta: { menuRoute: "moduleAccountReceivable" },
        component: () => import("../views/folderModulesPays/ControlAccountPaysCxCDetailView.vue"),
      },
      {
        path: "EditviewAccountPaysCxC/:id",
        name: "EditAccountPaysCxC",
        meta: { menuRoute: "moduleAccountReceivable" },
        component: () => import("../views/folderModulesPays/ControlAccountPaysCxCEditView.vue"),
      },
      {
        path: "FolderBanks/listadoPagosPorProveedor",
        name: "listBankCxP",
        component: () => import("../views/FolderBanks/ListadoPagosPorProveedorView.vue"),
      },
      {
        path: "FolderBanks/registroPayForProveedor",
        name: "registroPayForProveedor",
        component: () => import("../views/FolderBanks/RegistroPagoProveedorView.vue"),
      },
      {
        // Administración > Bancos > Solicitudes de Pago (pendientes / rechazadas / histórico)
        path: "FolderBanks/solicitudesPago",
        name: "solicitudesPagoBancos",
        component: () => import("../views/FolderBanks/SolicitudesPagoBancosView.vue"),
      },
      {
        // Operaciones > Facturación y Bancos > Ingresos pendientes por confirmar (solicitudes de cobro)
        path: "FolderBanks/ingresosPendientesConfirmar",
        name: "ingresosPendientesConfirmar",
        component: () => import("../views/FolderBanks/IngresosPendientesConfirmarView.vue"),
      },
      {
        // Nuevo ingreso precargado desde una Solicitud de Cobro confirmada (Registrar en Bancos)
        path: "FolderBanks/registroCobroSolicitud/:token",
        name: "registroCobroSolicitud",
        meta: { menuRoute: "registroPayForCliente" },
        component: () => import("../views/FolderBanks/RegistroCobroSolicitudView.vue"),
      },
      {
        // "REGISTRAR EN BANCO" abre esta pestaña al instante; aquí se genera el token y pasa al formulario
        path: "FolderBanks/registroCobroDesdeSolicitud/:codigo",
        name: "registroCobroDesdeSolicitud",
        meta: { menuRoute: "registroPayForCliente", solicitud: "cobro" },
        component: () => import("../views/FolderBanks/PrepararRegistroSolicitudView.vue"),
      },
      {
        path: "FolderBanks/registroPagoDesdeSolicitud/:id",
        name: "registroPagoDesdeSolicitud",
        meta: { menuRoute: "registroPayForProveedor", solicitud: "pago" },
        component: () => import("../views/FolderBanks/PrepararRegistroSolicitudView.vue"),
      },
      {
        // Nueva salida precargada desde una Solicitud de Pago (Control de Gastos > Transferir)
        path: "FolderBanks/registroPagoSolicitud/:token",
        name: "registroPagoSolicitud",
        meta: { menuRoute: "registroPayForProveedor" },
        component: () => import("../views/FolderBanks/RegistroPagoSolicitudView.vue"),
      },
      {
        path: "FolderBanks/verPagosPorProveedor/:id",
        name: "verPagosPorProveedor",
        meta: { menuRoute: "listBankCxP" },
        component: () => import("../views/FolderBanks/VerPagosPorProveedorView.vue"),
      },
      {
        path: "FolderBanks/editarPagosPorProveedor/:id",
        name: "editarPagosPorProveedor",
        meta: { menuRoute: "listBankCxP" },
        component: () => import("../views/FolderBanks/EditarPagosPorProveedorView.vue"),
      },
      {
        path: "FolderBanks/editarPagosPorCliente/:id",
        name: "editarPagosPorCliente",
        meta: { menuRoute: "listBankCxC" },
        component: () => import("../views/FolderBanks/EditarPagosPorClienteView.vue"),
      },
      {
        path: "FolderBanks/listadoPagosPorCliente",
        name: "listBankCxC",
        component: () => import("../views/FolderBanks/ListadoPagosPorClienteView.vue"),
      },
      {
        path: "FolderBanks/registroPayForCliente",
        name: "registroPayForCliente",
        component: () => import("../views/FolderBanks/RegistroPagoClienteView.vue"),
      },
      {
        path: "FolderBanks/verPagosPorCliente/:id",
        name: "verPagosPorCliente",
        meta: { menuRoute: "listBankCxC" },
        component: () => import("../views/FolderBanks/VerPagosPorClienteView.vue"),
      },
      {
        path: "folderReports/listProgrammedPayment",
        name: "listProgrammedPayment",
        component: () => import("../views/programmedPayment/ListProgrammedPaymentView.vue"),
      },
      {
        path: "folderBilling/lstFacturacion",
        name: "lstFacturacion",
        component: () => import("../views/folderBilling/ListFacturacionView.vue"),
      },
      {
        path: "folderConsolidation",
        name: "lstConsolidation",
        component: () =>
          import("../views/folderConsolidacion/ConsolidacionView.vue"),
      },
      {
        path: "folderConsolidation/registro",
        name: "newConsolidation",
        component: () =>
          import("../views/folderConsolidacion/NuevaConsolidacionView.vue"),
      },
      {
        path: "folderReports/balanceGanancia",
        name: "lstEstadoGanancias",
        component: () => import("../views/balance/BalanceGananciaView.vue"),
      },
      {
        path: "folderRequest/listFlujoMensual",
        name: "listFlujoMensual",
        component: () => import("../views/balance/FlujoOperacionesMesView.vue"),
      },
      {
        path: "folderPricing/lstQuote",
        name: "lstQuote",
        component: () => import("../views/folderPricing/ListPricing.vue"),
      },
      {
        // PRICING > COTIZACIÓN > COMUNICACIÓN CON PROVEEDORES: llamadas y mensajes con los proveedores
        path: "folderPricing/comunicacion-proveedores",
        name: "comunicacionProveedor",
        component: () => import("../views/folderPricing/ComunicacionProveedor.vue"),
      },
      {
        path: "folderPricing/newQuote",
        name: "newQuote",
        component: () => import("../views/folderPricing/NewQuote.vue"),
      },
      {
        path: "folderPricing/verQuote/:id/:step?",
        name: "verQuote",
        meta: { menuRoute: "lstQuote" },
        component: () => import("../views/folderPricing/VerPricing.vue"),
      },
      {
        path: "folderPricing/editQuote/:id",
        name: "editQuote",
        meta: { menuRoute: "lstQuote" },
        component: () => import("../views/folderPricing/EditarPricing.vue"),
      },
      {
        path: "folderPricing/operacionesQuote/:requestId",
        name: "operacionesQuote",
        meta: { menuRoute: "lstQuote" },
        component: () => import("../views/folderPricing/OperacionesQuote.vue"),
      },
      {
        path: "folterCargaMasiva/carga_calculadora",
        name: "cargaMasivaCalc",
        component: () =>
          import("../../src/views/folterCargaMasiva/CargaMasivaCalculadora.vue"),
      },
      {
        path: "folterCargaMasiva/carga_control_gastos",
        name: "cargaMasivaControlGasto",
        component: () =>
          import("../../src/views/folterCargaMasiva/CargaMasivaControlGastos.vue"),
      },
      {
        path: "folterCalculadora/list_user_calc",
        name: "listUserCalc",
        component: () => import("../../src/views/Calculadora/ListUserCalc.vue"),
      },
      {
        path: "enterprise/listado",
        name: "listEnterprise",
        component: () => import("../views/FolderEnterprise/ListadoEmpresas.vue"),
      },
      {
        path: "enterprise/nuevo",
        name: "newEnterprise",
        meta: { menuRoute: "listEnterprise" },
        component: () => import("../views/FolderEnterprise/NuevaEmpresa.vue"),
      },
      {
        path: "enterprise/read/:id",
        name: "readEnterprise",
        meta: { menuRoute: "listEnterprise" },
        component: () => import("../views/FolderEnterprise/VerEmpresa.vue"),
      },
      {
        path: "enterprise/update/:id",
        name: "updateEnterprise",
        meta: { menuRoute: "listEnterprise" },
        component: () => import("../views/FolderEnterprise/ActualizarEmpresa.vue"),
      },
      {
        path: "marketing/list",
        name: "listMarketing",
        component: () => import("../views/FolderMarketing/ListaMarketing.vue"),
      },
      {
        path: "type_phone/list",
        name: "listTypePhone",
        component: () => import("../views/FolderTypePhone/ListaTiposTelefono.vue"),
      },
      {
        path: "document/list",
        name: "listDocument",
        component: () => import("../views/FolderDocument/ListaDocumentos.vue"),
      },
      {
        path: "year/list",
        name: "listYear",
        component: () => import("../views/FolderYear/ListaAnios.vue"),
      },
      {
        path: "sex/list",
        name: "listSex",
        component: () => import("../views/FolderSex/ListaGeneros.vue"),
      },
      {
        path: "groupservices/list",
        name: "listGroupServices",
        component: () => import("../views/FolderGroupServices/ListaServicios.vue"),
      },
      {
        path: "item_services/listado",
        name: "listItemServices",
        component: () =>
          import("../views/FolderGroupServices/ItemServices.vue"),
      },
      {
        path: "incoterms/list",
        name: "incotermsServices",
        component: () => import("../views/FolderIncoterm/ListaIncoterms.vue"),
      },
      {
        path: "performance/list",
        name: "performance",
        component: () => import("../views/FolderPerformance/ListaPerformance.vue"),
      },
      {
        path: "bank/cuentas",
        name: "cuentasBancariasListado",
        component: () => import("../views/FolderBanks/CuentasBancariasListado.vue"),
      },
      {
        path: "tipo_proveedor/listado",
        name: "tipoProveedor",
        component: () => import("../views/TipoProveedor/ListTipoProveedor.vue"),
      },
      {
        path: "bank/list",
        name: "bankList",
        component: () => import("../views/FolderBanks/ListaBancos.vue"),
      },
      {
        path: "modality/list",
        name: "listModality",
        component: () => import("../views/FolderModality/ListaModalidades.vue"),
      },
      {
        path: "transport/list",
        name: "listTransport",
        component: () => import("../views/FolderTransport/ListaTransportes.vue"),
      },
      {
        path: "gastos/list",
        name: "listGastos",
        component: () => import("../views/FolderGasto/ListaGastos.vue"),
      },
      {
        path: "sub_gasto/list",
        name: "listSubGasto",
        component: () => import("../views/FolderGasto/ListSubGasto.vue"),
      },
      {
        path: "coins/list",
        name: "listCoins",
        component: () => import("../views/FolderCoins/ListaMonedas.vue"),
      },
      {
        path: "ingreso/list",
        name: "listIngresos",
        component: () => import("../views/FolderIngresos/ListaIngresos.vue"),
      },
      {
        path: "sub_ingreso/listado",
        name: "listSubIngresos",
        component: () => import("../views/FolderIngresos/ListSubIngreso.vue"),
      },
      {
        path: "containers/list",
        name: "listContainers",
        component: () => import("../views/FolderContainers/ListaContenedores.vue"),
      },
      {
        path: "shipment/listado",
        name: "listShipment",
        component: () => import("../views/FolderTipoCarga/ListaTiposCarga.vue"),
      },
      {
        path: "multiplicador/listado",
        name: "listMultiplicador",
        component: () => import("../views/FolderMultiplicador/ListaMultiplicadores.vue"),
      },
      {
        path: "airlines/listado",
        name: "listAirlines",
        component: () => import("../views/Airlines/ListAirlines.vue"),
      },
      {
        path: "quote_status/listado",
        name: "listQuoteStatus",
        component: () => import("../views/StatusQuote/ListQuoteStatus.vue"),
      },
      {
        path: "puertos/listado",
        name: "listPort",
        component: () => import("../views/Port/ListPort.vue"),
      },
      {
        path: "motonave/listado",
        name: "listMotonave",
        component: () => import("../views/Motonave/ListMotonave.vue"),
      },
      {
        path: "state/listado",
        name: "listState",
        component: () => import("../views/State/ListState.vue"),
      },
      {
        path: "city/listado",
        name: "listCity",
        component: () => import("../views/City/ListCity.vue"),
      },
      {
        path: "town/listado",
        name: "listTown",
        component: () => import("../views/Town/ListTown.vue"),
      },
      {
        path: "impuestos/listado",
        name: "listImpuestos",
        component: () => import("../views/MasterUsuario/ListImpuesto.vue"),
      },
      {
        path: "tipo_telefono/listado",
        name: "listTipoTelefeno",
        component: () => import("../views/MasterUsuario/ListTipoTelefono.vue"),
      },
      {
        path: "notas_cotizacion/listado",
        name: "ListNotasCotizacion",
        component: () =>
          import("../views/MasterUsuario/ListNotasCotizacion.vue"),
      },
      {
        path: "metodos_pago_proveedor/listado",
        name: "ListMetodosPagoProveedor",
        component: () =>
          import("../views/MasterUsuario/ListMetodosPagoProveedor.vue"),
      },
      {
        path: "categoria_servicio/listado",
        name: "ListBegend",
        component: () => import("../views/Begend/ListBegend.vue"),
      },
      {
        path: "type_servicio/listado",
        name: "ListPayment",
        component: () => import("../views/TypePayment/ListTypePayment.vue"),
      },
      {
        path: "folderTraffic/status",
        name: "lstTrafficStatus",
        component: () => import("../views/folderTraffic/ListTrafficStatus.vue"),
      },
      {
        path: "usuarios/listado",
        name: "listUser",
        component: () => import("../views/Users/ListUsuarios.vue"),
      },
      {
        // EMPRESA Y USUARIO > NOTIFICACIONES (quién recibe cada alerta)
        path: "configuracion/notificaciones",
        name: "configNotificaciones",
        component: () => import("../views/Configuracion/ConfigNotificaciones.vue"),
      },
      {
        // Historial de solicitudes de tareas (tipo correo); se abre desde el sobre de la cabecera, sin menú
        path: "tareas/historial",
        name: "tareasHistorial",
        component: () => import("../views/Tareas/TareasHistorial.vue"),
      },
      {
        path: "usuarios/nuevo",
        name: "registroUser",
        meta: { menuRoute: "listUser" },
        component: () => import("../views/Users/NuevoUsuaurio.vue"),
      },
      {
        path: "usuarios/carga-masiva",
        name: "cargaMasivaUsuarios",
        meta: { menuRoute: "listUser" },
        component: () => import("../views/Users/CargaMasivaUsuarios.vue"),
      },
      {
        path: "usuarios/editar/:id",
        name: "editarUser",
        meta: { menuRoute: "listUser" },
        component: () => import("../views/Users/EditarUsuario.vue"),
      },
      {
        path: "usuarios/ver/:id",
        name: "verUser",
        meta: { menuRoute: "listUser" },
        component: () => import("../views/Users/VerUsuario.vue"),
      },
      {
        path: "posicion/listado",
        name: "lstPosition",
        component: () => import("../views/Roles/RoleList.vue"),
      },
      {
        path: "posicion/nuevo",
        name: "nuevoPosicion",
        meta: { menuRoute: "lstPosition" },
        component: () => import("../views/Roles/RoleForm.vue"),
      },
      {
        path: "posicion/editar/:id",
        name: "editarPosicion",
        meta: { menuRoute: "lstPosition" },
        component: () => import("../views/Roles/RoleForm.vue"),
      },
      {
        path: "posicion/ver/:id",
        name: "verPosicion",
        meta: { menuRoute: "lstPosition" },
        component: () => import("../views/Roles/RoleDetail.vue"),
      },
      {
        path: "posicion/permisos",
        name: "lstPermissions",
        component: () => import("../views/Roles/PermissionList.vue"),
      },
      // {
      //   path: "/reporte/control_file",
      //   name: "reportsControlFile",
      //   component: () =>
      //     import("../views/folderReports/reportsControlFile.vue"),
      // },
      {
        path: "comentarios_predefinidos/listado",
        name: "listComentariosPredefinidos",
        component: () =>
          import("../views/FolderComentariosPredefinidos/ListaComentariosPredefinidos.vue"),
      },
      {
        path: "suscripcion",
        name: "lstPlanes",
        component: () =>
          import("../views/SubscriptionPackages/SubscriptionPackages.vue"),
      },
      {
        path: "mi-plan",
        name: "miPlan",
        component: () => import("../views/MyPlan/MyPlan.vue"),
      },
      {
        path: "paginas-legales",
        name: "legalPagesAdmin",
        component: () => import("../views/Legal/LegalPagesAdmin.vue"),
      },
      {
        path: "historial-facturacion",
        name: "billingHistory",
        component: BillingHistory,
        props: { screen: "billingHistory" },
      },
      {
        path: "facturacion-membresia",
        name: "lstFacturacionMembresia",
        component: BillingHistory,
        props: { screen: "lstFacturacionMembresia" },
      },
      {
        path: "pasarela/cobros",
        name: "pasarelaCobros",
        component: () => import("../views/PasarelaCobros/PasarelaCobros.vue"),
      },
      // {
      //   path: "suscripcion3",
      //   name: "lstPlanes",
      //   component: () =>
      //     import("../views/Membresia/RegistroMembresiacarlos2.vue"),
      // },
      // {
      //   path: "suscripcion2",
      //   name: "lstPlanes",
      //   component: () =>
      //     import("../views/Membresia/RegistroMembresia.vue"),
      // },
      {
        path: "folderFolderBanks/editar_salida/:nro_operacion",
        name: "EditarSalida",
        meta: { menuRoute: "listBankCxP" },
        component: () =>
          import("../views/FolderBanks/EditarPagoPorProveedor.vue"),
      },
      {
        path: "folderFolderBanks/editar_ingreso/:nro_operacion",
        name: "EditarCobroCliente",
        meta: { menuRoute: "listBankCxC" },
        component: () => import("../views/FolderBanks/EditarCobroCliente.vue"),
      },
      {
        path: "ficheros/listado_status_house",
        name: "lstEstadoBitaco",
        component: () => import("../views/TrackingCatalog/TrackingCatalog.vue"),
      },
      {
        path: "lstEnterpriseRegister",
        name: "lstEnterpriseRegister",
        component: () => import("../views/Branch/ListadoBranch.vue"),
      },
      {
        path: "cargaMasivaMaster",
        name: "cargaMasivaMaster",
        component: () => import("../views/CargaMasivaMaster/CargaMasivaMaster.vue"),
      },
      {
        path: "cargaMasivaHouse",
        name: "cargaMasivaHouse",
        component: () => import("../views/CargaMasivaHouse/CargaMasivaHouse.vue"),
      },
      {
        path: "newCotizacionAduana",
        name: "newCotizacionAduana",
        component: () => import("../views/Aduana/NewQuote.vue"),
      },
      {
        path: "lstQuoteAduanaAduana",
        name: "lstQuoteAduanaAduana",
        component: () => import("../views/Aduana/ListAduana.vue"),
      },
      // {
      //   path: "lstQuoteAduanaAduana",
      //   name: "lstQuoteAduanaAduana",
      //   component: () => import("../views/Aduana/ListAduana.vue"),
      // },
      {
        path: "EditarAduana/:id",
        name: "EditarAduana",
        meta: { menuRoute: "lstQuoteAduanaAduana" },
        component: () => import("../views/Aduana/EditarAduana.vue"),
      },
      {
        path: "VerAduana/:id/:step?",
        name: "VerAduana",
        meta: { menuRoute: "lstQuoteAduanaAduana" },
        component: () => import("../views/Aduana/VerAduana.vue"),
      },
      {
        path: "RegistroSuscripcion",
        name: "RegistroSuscripcion",
        component: () => import("../views/Suscripcion/RegistroSuscripcion.vue"),
      },
      {
        path: "ServiciosCostosFijosFCL",
        name: "ServiciosCostosFijosFCL",
        component: () =>
          import("../views/Calculadora/FCL/ServiciosCostosFijosFCL.vue"),
      },
      {
        path: "ServiciosCostosFijosLCL",
        name: "ServiciosCostosFijosLCL",
        component: () =>
          import("../views/Calculadora/LCL/ServiciosCostosFijosLCL.vue"),
      },
      {
        path: "ServiciosCostosFijosAereo",
        name: "ServiciosCostosFijosAereo",
        component: () =>
          import("../views/Calculadora/AEREO/ServiciosCostosFijosAereo.vue"),
      },
      {
        path: "folterCalculadora/cotizacion/:id",
        name: "UserCalculadoraVer",
        meta: { menuRoute: "listUserCalc" },
        component: () => import("../views/Calculadora/UserCalculadoraVer.vue"),
        // @ts-expect-error duplicate keys: the later path, name and component win, so UserCalculadoraVer is unreachable
        path: "folderPlantillas/servicios_tarifas",
        // @ts-expect-error duplicate key
        name: "ServiciosTarifasPlantillas",
        // @ts-expect-error duplicate key
        component: () =>
          import("../views/FolderPlantillas/ServiciosTarifas.vue"),
      },
      {
        path: "folderConfig/estatus_defecto",
        name: "EstatusDefecto",
        component: () => import("../views/FolderConfig/EstatusDefecto.vue"),
      },
      {
        path: "configuracion/costos",
        name: "CostosPricing",
        component: () =>
          import("../views/Configuracion/Pricing/CostosPricing.vue"),
      },
      {
        path: "pricing/profit",
        name: "listPricingProfit",
        meta: { menuRoute: "RegistroProfitPricing" },
        component: () =>
          import("../views/PricingProfit/ListadoProfitPricing.vue"),
      },
      {
        path: "pricing/profit/registro",
        name: "RegistroProfitPricing",
        component: () =>
          import("../views/PricingProfit/RegistroProfitPricing.vue"),
      },
      {
        path: "configuracion/aduanas/impuestos",
        name: "aduanaTaxes",
        component: () => import("../views/Configuracion/Aduanas/AduanaTaxes.vue"),
      },
      {
        path: "configuracion/aduanas/notas",
        name: "aduanaNotes",
        component: () => import("../views/Configuracion/Aduanas/AduanaNotes.vue"),
      },
      {
        path: "configuracion/aduanas/subtipos",
        name: "aduanaSubtypes",
        component: () => import("../views/Configuracion/Aduanas/AduanaSubtypes.vue"),
      },
      {
        path: "aduana/cotizar",
        name: "aduanaQuoteNew",
        component: () => import("../views/AduanaQuote/AduanaQuoteForm.vue"),
      },
      {
        path: "aduana/cotizaciones",
        name: "aduanaQuoteList",
        component: () => import("../views/AduanaQuote/AduanaQuoteList.vue"),
      },
      {
        path: "aduana/cotizaciones/:quoteId",
        name: "aduanaQuoteView",
        meta: { menuRoute: "aduanaQuoteList" },
        props: ({ params }: RouteLocationNormalized) => ({ quoteId: params.quoteId, readonly: true }),
        component: () => import("../views/AduanaQuote/AduanaQuoteForm.vue"),
      },
      {
        path: "aduana/cotizaciones/:quoteId/editar",
        name: "aduanaQuoteEdit",
        meta: { menuRoute: "aduanaQuoteList" },
        props: true,
        component: () => import("../views/AduanaQuote/AduanaQuoteForm.vue"),
      },
      {
        path: "configuracion/sub_tipo_embarque",
        name: "lstShipmentSubtype",
        component: () => import("../views/Configuracion/Pricing/ShipmentSubtype.vue"),
      },
      {
        path: "configuracion/texto_whatsapp_cotizacion",
        name: "TextoWhatsappCotizacion",
        component: () =>
          import("../views/Configuracion/Pricing/TextoWhatsappCotizacion.vue"),
      },
      {
        path: "configuracion/provider_quote_email_template",
        name: "providerQuoteEmailTemplate",
        component: () =>
          import("../views/Configuracion/Pricing/ProviderQuoteEmailTemplate.vue"),
      },
      {
        path: "configuracion/quote_priorities",
        name: "quotePriorities",
        component: () =>
          import("../views/Configuracion/Pricing/QuotePrioritiesView.vue"),
      },
      {
        path: "configuracion/quote_special_rate_notice",
        name: "quoteSpecialRateNotice",
        component: () =>
          import("../views/Configuracion/Pricing/SpecialRateNoticeView.vue"),
      },
      {
        path: "reporte/ReporteGanancia",
        name: "ReporteGanancia",
        component: () =>
          import("../views/folderReports/ReporteGanancia.vue"),
      },
      {
        path: "reporte/ReporteGananciaDetallado",
        name: "ReporteGananciaDetallado",
        component: () =>
          import("../views/folderReports/ReporteGananciaDetallado.vue"),
      },
      {
        path: "reporte/top_clientes",
        name: "TopClientes",
        component: () => import("../views/folderReports/TopClientes.vue"),
      },
      {
        path: "reporte/pricing_instructivos",
        name: "PricingInstructivos",
        component: () => import("../views/folderReports/PricingInstructivos.vue"),
      },
      {
        path: "reporte/historico_cliente",
        name: "clientAccountHistory",
        component: () => import("../views/folderReports/HistoricoCliente.vue"),
      },
      {
        path: "reporte/historico_proveedor",
        name: "providerAccountHistory",
        component: () => import("../views/folderReports/HistoricoProveedor.vue"),
      },
      {
        path: "calculadora/ver_cotizacion",
        name: "VerCotizacionCalculadora",
        meta: { menuRoute: "listUserCalc" },
        component: () =>
          import("../views/Calculadora/VerCotizacionCalculadora.vue"),
      },
      {
        path: "calculadora/configuracion_opciones",
        name: "calcOpciones",
        component: () =>
          import("../views/Calculadora/ConfiguracionOpcionCalculadora.vue"),
      },
    ],
  },
  {
    path: "/tracking/:token",
    name: "tracking",
    component: () => import("../views/folderHouse/TrackingHouse.vue"),
  },
  {
    path: "/reestablecer_clave/:token",
    name: "ReestablecerClave",
    component: () => import("../views/Security/ReestablecerClave.vue"),
  },

  // {
  //   path: "*",

  //   component: Main,
  //   children: [
  //     {
  //       path: "",
  //       redirect: "/home/main",
  //     },
  //   ],
  // },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (to.hash) return { el: to.hash, behavior: "smooth" };
    if (savedPosition || !to.meta.scrollToTop) return savedPosition ?? undefined;
    return { left: 0, top: 0 };
  },
});

router.beforeEach(signedInGuard);
router.beforeEach(permissionGuard);
router.beforeEach(resumeSessionGuard);
router.beforeEach(resetSessionOnLogin);
router.beforeEach(planAccessGuard);
router.beforeEach(trafficHouseGuard);
router.beforeEach(newVersionGuard);
// Se repite con la pantalla ya descargada: la sesión pudo cerrarse mientras tanto (otra pestaña, token vencido).
router.beforeResolve(signedInGuard);
router.afterEach(resetMainTitle);
export default router;

