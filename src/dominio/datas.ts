import type { DataISO } from "./tipos";

export type { DataISO };

const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const FORMATO_SP = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const p2 = (n: number) => String(n).padStart(2, "0");

function partes(d: DataISO): [number, number, number] {
  const [a, m, dia] = d.split("-").map(Number);
  return [a, m - 1, dia];
}

/** Data de hoje no fuso de São Paulo. */
export function hojeSP(agora: Date = new Date()): DataISO {
  return FORMATO_SP.format(agora);
}

export function diasNoMes(indice: number): number {
  const ano = Math.floor(indice / 12);
  const mes0 = indice - ano * 12;
  if (mes0 === 1) return (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0 ? 29 : 28;
  return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes0];
}

/** Data no mês, limitando o dia ao último do mês; mes0 fora de 0–11 rola o ano. */
export function dataNoMes(ano: number, mes0: number, dia: number): DataISO {
  const indice = ano * 12 + mes0;
  const a = Math.floor(indice / 12);
  const m = indice - a * 12;
  const d = Math.min(Math.max(dia, 1), diasNoMes(indice));
  return `${a}-${p2(m + 1)}-${p2(d)}`;
}

export function indiceMes(d: DataISO): number {
  const [a, m] = partes(d);
  return a * 12 + m;
}

export function somarMeses(d: DataISO, n: number): DataISO {
  const [a, m, dia] = partes(d);
  return dataNoMes(a, m + n, dia);
}

function diasDesdeEpoca(d: DataISO): number {
  // algoritmo de dias civis (Howard Hinnant), só aritmética inteira
  const [ano, mes0, dia] = partes(d);
  const m = mes0 + 1;
  const a = ano - (m <= 2 ? 1 : 0);
  const era = Math.floor(a / 400);
  const yoe = a - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + dia - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Dias de a até b (positivo se b é depois de a). */
export function diferencaDias(a: DataISO, b: DataISO): number {
  return diasDesdeEpoca(b) - diasDesdeEpoca(a);
}

export function rotuloMes(indice: number): string {
  const ano = Math.floor(indice / 12);
  return `${MESES[indice - ano * 12]} ${ano}`;
}

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "2027-01-10" → "10/jan". */
export function diaMesCurto(d: DataISO): string {
  return `${d.slice(8, 10)}/${MESES_CURTOS[Number(d.slice(5, 7)) - 1]}`;
}
