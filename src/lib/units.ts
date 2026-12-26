/** Inches to the nearest eighth, as makers read them. */
export const inchFmt = (n: number) => `${Math.round(n * 8) / 8} in`;
/** Dollars and cents. */
export const money = (n: number) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
