import { defineStore } from "pinia";
import { ref } from "vue";
import axios from "@/api/http";
import type { ApiResponse } from "@/types/api";
import type { BancoGastoDetalle, TotalMasterAgrupado, TotalMasterMes } from "@/types/finanzas";
import { sessionBranchId } from "@/utils/sesion";
import { downloadPdf } from "@/utils/pdfDownload";
import { requestQuoteReport } from "@/utils/quoteReportSocket";

export const useReportesStore = defineStore("reportes", () => {
  const listDetalle = ref<BancoGastoDetalle[]>([]);
  const totalMasterAgrupado = ref<TotalMasterAgrupado | never[]>({});
  const totalMasterPorMes = ref<TotalMasterMes[]>([]);

  function setTotalMasterAgrupado(data: TotalMasterAgrupado | never[]): void {
    console.log("data", data);
    totalMasterAgrupado.value = data;
  }

  async function exportReporteFile(filtros: Record<string, unknown>): Promise<void> {
    await downloadPdf(
      { method: "post", url: import.meta.env.VITE_URL_MAIN + "createdPDF", data: filtros },
      "REPORTE_CONTROL_FILE.pdf",
    );
  }
  // Lista de Control de Gastos > EXPORTAR: PDF de los masters que se ven en el listado, generado en segundo plano
  // (igual que el reporte de pricing: se descarga solo cuando está listo).
  async function exportControlGastos(ids: number[], filtros: Record<string, unknown>): Promise<void> {
    await requestQuoteReport(
      { method: "post", url: import.meta.env.VITE_URL_MAIN + "export_control_gastos_pdf", data: { ids, filtros } },
      "CONTROL_EXPEDIENTES.pdf",
    );
  }
  // Reporte Control de File > GENERAR PDF > "Versión nueva": mismos filtros del reporte, diseño del EXPORTAR de
  // Control de Gastos (se genera en segundo plano, igual que exportControlGastos).
  async function exportReporteFileNuevo(filtros: Record<string, unknown>): Promise<void> {
    await requestQuoteReport(
      { method: "post", url: import.meta.env.VITE_URL_MAIN + "export_control_file_nuevo_pdf", data: filtros },
      "CONTROL_EXPEDIENTES.pdf",
    );
  }
  async function getListarBancosgastosDetalles(data: Record<string, unknown>): Promise<void> {
    data.id_branch = sessionBranchId();

    const config = {
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + `listar_banco_gasto_detalles`,
      headers: {
        "Content-Type": "application/json",
      },
      params: data,
    };
    await axios<ApiResponse<BancoGastoDetalle[]>>(config)
      .then(function (response) {
        if (response.data.estadoflag) {
          listDetalle.value = response.data.data;
        } else {
          listDetalle.value = [];
        }
      })
      .catch(function (error) {
        console.error(error);
      });
  }
  async function getTotalesMasterAgrupado(data: Record<string, unknown>): Promise<void> {
    const config = {
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + `obtener_totales_master_general`,
      params: data,
      headers: {
        "Content-Type": "application/json",
      },
    };
    await axios<ApiResponse<TotalMasterAgrupado[]>>(config)
      .then((response) => {
        const data = response.data;
        sessionStorage.setItem("auth-token", data.token!);
        if (data.estadoflag) {
          setTotalMasterAgrupado(data.data[0]!);
        } else {
          setTotalMasterAgrupado([]);
        }
      })
      .catch((error) => {
        console.log("Error al obtener los datos:", error);
      });
  }
  async function printTotalesMasterPorMes(periodo: Record<string, unknown>): Promise<void> {
    await downloadPdf(
      { method: "get", url: import.meta.env.VITE_URL_MAIN + "imprimir_reporte_ganancia", params: periodo },
      `REPORTE_GANANCIA_${periodo.year}.pdf`,
    );
  }
  async function imprimirReporteGananciaDetallado(periodo: Record<string, unknown>): Promise<void> {
    await downloadPdf(
      { method: "get", url: import.meta.env.VITE_URL_MAIN + "imprimir_reporte_ganancia_detallado", params: periodo },
      `REPORTE_GANANCIA_DETALLADO_${periodo.year}.pdf`,
    );
  }
  async function getTotalesMasterPorMes(data: Record<string, unknown>): Promise<void> {
    const config = {
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + `obtener_totales_master_por_mes`,
      params: data,
      headers: {
        "Content-Type": "application/json",
      },
    };
    await axios<ApiResponse<TotalMasterMes[]>>(config)
      .then((response) => {
        const data = response.data;
        sessionStorage.setItem("auth-token", data.token!);
        if (data.estadoflag) {
          totalMasterPorMes.value = data.data;
        } else {
          totalMasterPorMes.value = [];
        }
      })
      .catch((error) => {
        console.log("Error al obtener los datos:", error);
      });
  }
  async function getTotalesMasterGeneralAgrupado(data: Record<string, unknown>): Promise<void> {
    const config = {
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + `obtener_totales_master_genetal_general`,
      params: data,
      headers: {
        "Content-Type": "application/json",
      },
    };
    await axios<ApiResponse<TotalMasterAgrupado[]>>(config)
      .then((response) => {
        const data = response.data;
        sessionStorage.setItem("auth-token", data.token!);
        if (data.estadoflag) {
          setTotalMasterAgrupado(data.data[0]!);
        } else {
          setTotalMasterAgrupado([]);
        }
      })
      .catch((error) => {
        console.log("Error al obtener los datos:", error);
      });
  }
  async function getTotalesMasterGeneralPorMes(data: Record<string, unknown>): Promise<void> {
    const config = {
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + `obtener_totales_master_genetal_por_mes`,
      params: data,
      headers: {
        "Content-Type": "application/json",
      },
    };
    await axios<ApiResponse<TotalMasterMes[]>>(config)
      .then((response) => {
        const data = response.data;
        sessionStorage.setItem("auth-token", data.token!);
        if (data.estadoflag) {
          totalMasterPorMes.value = data.data;
        } else {
          totalMasterPorMes.value = [];
        }
      })
      .catch((error) => {
        console.log("Error al obtener los datos:", error);
      });
  }

  return {
    listDetalle,
    totalMasterAgrupado,
    totalMasterPorMes,
    exportReporteFile,
    exportControlGastos,
    exportReporteFileNuevo,
    getListarBancosgastosDetalles,
    getTotalesMasterAgrupado,
    printTotalesMasterPorMes,
    imprimirReporteGananciaDetallado,
    getTotalesMasterPorMes,
    getTotalesMasterGeneralAgrupado,
    getTotalesMasterGeneralPorMes,
  };
});
