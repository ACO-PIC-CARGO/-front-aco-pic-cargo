import { filled, isWhole } from "./aduanaQuoteQuantity";

type Rule = (value: unknown) => true | string;

const wholeAtLeast = (value: unknown, minimum: number) => isWhole(value) && Number(value) >= minimum;

export const required = (message: string): Rule[] => [(value) => filled(value) || message];
export const positive = (message: string): Rule[] => [(value) => Number(value) > 0 || message];
export const wholeFrom = (minimum: number, message: string): Rule[] => [(value) => wholeAtLeast(value, minimum) || message];
export const optionalWholeFrom = (minimum: number, message: string): Rule[] => [
  (value) => !filled(value) || wholeAtLeast(value, minimum) || message,
];
