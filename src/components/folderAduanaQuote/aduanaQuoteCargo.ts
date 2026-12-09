import { roundMoney } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";
import type { Amount } from "@/types/aduanaQuote";
import { roundQuantity, toNumber } from "./aduanaQuoteQuantity";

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

type CargoField = "packages" | "weight_kg" | "volume_m3";
export type CargoTotals = Record<CargoField, number>;

const factorOf = (units: Unit[], value: number) => units.find((unit) => unit.value === value)?.factor ?? 1;

const pieceVolume = (row: PieceRow) =>
  row.packages * row.length * row.width * row.height * factorOf(LENGTH_UNITS, row.lengthUnit) ** 3;
const pieceWeight = (row: PieceRow) => row.packages * row.weightPerPackage * factorOf(WEIGHT_UNITS, row.weightUnit);

export const pieceTotals = (row: PieceRow): CargoTotals => ({
  packages: row.packages,
  weight_kg: roundMoney(pieceWeight(row)),
  volume_m3: roundQuantity(pieceVolume(row)),
});

export const sumPieces = (rows: Record<CargoField, Amount>[]): CargoTotals => {
  const sum = (field: CargoField) => rows.reduce((total, row) => total + toNumber(row[field]), 0);
  return { packages: sum("packages"), weight_kg: roundMoney(sum("weight_kg")), volume_m3: roundQuantity(sum("volume_m3")) };
};

type ShipmentCode = { code?: string } | null | undefined;

export const isFcl = (shipment: ShipmentCode) => shipment?.code === "FCL";
export const isAir = (shipment: ShipmentCode) => shipment?.code === "Aéreo";

export const volumetricWeight = (m3: number) => roundMoney(m3 * VOLUMETRIC_FACTOR);
export const chargeableWeight = (kg: number, m3: number) => Math.max(roundMoney(kg), volumetricWeight(m3));
