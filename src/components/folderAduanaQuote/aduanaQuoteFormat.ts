const MONEY = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const money = (value: number) => MONEY.format(value);
export const dayMonthYear = (isoDay: string) => isoDay.split("-").reverse().join("/");
