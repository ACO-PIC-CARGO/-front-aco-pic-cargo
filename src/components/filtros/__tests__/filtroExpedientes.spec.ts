import { describe, expect, it } from "vitest";
import { filtroExpedientesVacio, filtrosActivos, paramsControlFile } from "../filtroExpedientes";
import type { TipoEmbarqueRaiz } from "@/types/app";

describe("filtros unidos: Lista de Expedientes y Reporte Control de File", () => {
  it("sin filtros, el reporte recibe todo vacío (todos los expedientes)", () => {
    const p = paramsControlFile(filtroExpedientesVacio());
    expect(p).toMatchObject({
      status_op: "", status_admin: "", sentido: "", id_operativo: "", desde: "", hasta: "",
      salidaflag: null, llegadaflag: null, disponibilidadflag: null,
      id_tipo_embarque: "", id_origen: "", gestion: "", fecha_etd_desde: "", fecha_eta_hasta: "",
    });
  });

  it("pasa los filtros del panel con los nombres del reporte y los nombres para el PDF", () => {
    const f = {
      ...filtroExpedientesVacio(),
      status_operativo: "0",
      status_administrativo: "2",
      id_sentido: 1,
      id_operador: 7,
      fecha_disp_desde: "2026-12-01",
      salidaflag: true,
      llegadaflag: false,
      id_tipo_embarque: { id: 3, embarque: "FCL" } as unknown as TipoEmbarqueRaiz,
      id_origen: 10,
      gestion: "SIN" as const,
      fecha_etd_desde: "2026-12-05",
      nombres: { tipo_embarque: "FCL", puerto_origen: "SHANGHAI", operador: "ANA" },
    };
    expect(paramsControlFile(f)).toMatchObject({
      status_op: "0",
      status_admin: "",
      sentido: 1,
      id_operativo: 7,
      desde: "2026-12-01",
      salidaflag: true,
      llegadaflag: false,
      disponibilidadflag: null,
      id_tipo_embarque: 3,
      id_origen: 10,
      gestion: "SIN",
      fecha_etd_desde: "2026-12-05",
      tipo_embarque: "FCL",
      puerto_origen: "SHANGHAI",
      operador: "ANA",
    });
  });
});

describe("botón Limpiar filtros", () => {
  it("cuenta solo los filtros aplicados: vacíos, Todos y estados en 2 no cuentan", () => {
    expect(filtrosActivos(filtroExpedientesVacio())).toBe(0);
    expect(filtrosActivos({ ...filtroExpedientesVacio(), status_operativo: "2", status_administrativo: "2" })).toBe(0);
    expect(filtrosActivos(null)).toBe(0);
    expect(
      filtrosActivos({
        ...filtroExpedientesVacio(),
        id_sentido: 1,
        id_tipo_embarque: { id: 3 } as unknown as TipoEmbarqueRaiz,
        salidaflag: false,
        status_operativo: "0",
        fecha_etd_desde: "2026-12-01",
      }),
    ).toBe(5);
  });
});
