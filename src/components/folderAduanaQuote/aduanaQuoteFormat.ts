const MONEY = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DOLLARS = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export const money = (value: number) => MONEY.format(value);
export const dollars = (value: number) => DOLLARS.format(value);
export const incotermTitle = (incoterm: { name?: string; description?: string }) =>
  [incoterm.name, incoterm.description].filter(Boolean).join(" - ");
export const profitColor = (profit: number) => (profit === 0 ? "red" : profit > 0 ? "success" : "error");
export const dayMonthYear = (isoDay: string) => isoDay.split("-").reverse().join("/");
