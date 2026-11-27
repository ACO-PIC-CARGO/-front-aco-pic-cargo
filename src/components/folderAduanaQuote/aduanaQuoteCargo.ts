import { roundMoney } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";
import { roundQuantity } from "./aduanaQuoteQuantity";

interface Unit {
  value: number;
  title: string;
  factor: number;
}

export const LENGTH_UNITS: Unit[] = [
  { value: 1, title: "Centímetros", factor: 0.01 },
  { value: 2, title: "Metros", factor: 1 },
  { value: 3, title: "Pulgadas", factor: 0.0254 },
  { value: 4, title: "Pies", factor: 0.3048 },
  { value: 5, title: "Milímetros", factor: 0.001 },
];

export const WEIGHT_UNITS: Unit[] = [
  { value: 1, title: "Kilos", factor: 1 },
  { value: 2, title: "Libras", factor: 0.4535 },
  { value: 3, title: "Toneladas", factor: 1000 },
];

const VOLUMETRIC_FACTOR = 166.66;

export interface PieceRow {
  packages: number;
  length: number;
  width: number;
  height: number;
  lengthUnit: number;
  weightPerPackage: number;
  weightUnit: number;
}

const factorOf = (units: Unit[], value: number) => units.find((unit) => unit.value === value)?.factor ?? 1;

const pieceVolume = (row: PieceRow) =>
  row.packages * row.length * row.width * row.height * factorOf(LENGTH_UNITS, row.lengthUnit) ** 3;
const pieceWeight = (row: PieceRow) => row.packages * row.weightPerPackage * factorOf(WEIGHT_UNITS, row.weightUnit);

export const pieceTotals = (rows: PieceRow[]) => ({
  packages: rows.reduce((total, row) => total + row.packages, 0),
  weight_kg: roundMoney(rows.reduce((total, row) => total + pieceWeight(row), 0)),
  volume_m3: roundQuantity(rows.reduce((total, row) => total + pieceVolume(row), 0)),
});

type ShipmentCode = { code?: string } | null | undefined;

export const isFcl = (shipment: ShipmentCode) => shipment?.code === "FCL";
export const isAir = (shipment: ShipmentCode) => shipment?.code === "Aéreo";

export const volumetricWeight = (m3: number) => roundMoney(m3 * VOLUMETRIC_FACTOR);
export const chargeableWeight = (kg: number, m3: number) => Math.max(roundMoney(kg), volumetricWeight(m3));
