interface MasterLock {
  statuslock?: number | boolean;
  statuslockadm?: number | boolean;
}

interface MasterRow extends MasterLock {
  id: number | string;
  status?: number;
  background?: string;
}

// Color de la fila = el del Reporte Control de File (lo calcula table_mastercontrol_listar con la misma regla)
const ROW_CLASSES: Record<string, string> = {
  "#F8BBD0": "rowVencido", // ya llegó y sigue abierto (rosado)
  "#00EA80": "rowLlego", // carga llegada (verde)
  "#FDDD0C": "rowLlegar", // a 5 días de llegar (amarillo)
  "#CFD8DC": "rowTransito", // falta más (gris)
  "#E1BEE7": "rowOtro", // ni importación ni exportación (morado)
};

export const blankToNull = <T>(value: T | "" | null | undefined): T | null =>
  value === "" || value === undefined || value === null ? null : value;

export const isEtaBeforeEtd = (etd?: string | null, eta?: string | null): boolean => Boolean(etd && eta && eta < etd);

export const availabilityBaseDate = (modalityCode: string | undefined, etd: string | null, eta: string | null) => {
  if (modalityCode === "I") return etd;
  if (modalityCode === "E") return eta;
  return null;
};

export const isMasterClosed = (master: MasterLock): boolean => Boolean(Number(master.statuslock) || Number(master.statuslockadm));

export const masterRowClass = (master: MasterRow): string | undefined => {
  // anulado: el Control de File no los lista; aquí siguen en rojo
  if (master.status === 0) return "rowNull";
  return ROW_CLASSES[(master.background ?? "").toUpperCase()];
};

export const mastersToMoveHouseTo = <T extends MasterRow>(masters: T[], currentId: number | string | string[]): T[] =>
  masters.filter((master) => master.status == 1 && !isMasterClosed(master) && String(master.id) !== String(currentId));
