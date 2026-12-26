/** A number in pt-BR with a fixed number of decimals ("4,50"). */
export const fmt = (n: number, digits = 2) => n.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
