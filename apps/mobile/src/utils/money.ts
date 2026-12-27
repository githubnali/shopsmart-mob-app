/** 24 -> "$24", 24.5 -> "$24.50" */
export const money = (dollars: number) => `$${Number.isInteger(dollars) ? dollars : dollars.toFixed(2)}`;
