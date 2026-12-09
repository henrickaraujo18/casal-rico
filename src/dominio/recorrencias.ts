import { dataNoMes, indiceMes } from "./datas";
import type { DataISO } from "./tipos";

/**
 * Datas de geração pendentes até hoje: uma por mês depois do último gerado (ou desde o mês
 * de criação), com o dia limitado ao fim do mês. Datas antes da criação não geram.
 */
export function lancamentosDevidos(
  rec: { dia: number; ultimoMesGerado: number | null; criadaEm: DataISO },
  hoje: DataISO,
): DataISO[] {
  const inicio = rec.ultimoMesGerado === null ? indiceMes(rec.criadaEm) : rec.ultimoMesGerado + 1;
  const datas: DataISO[] = [];
  for (let m = inicio; m <= indiceMes(hoje); m++) {
    const d = dataNoMes(Math.floor(m / 12), m % 12, rec.dia);
    if (d >= rec.criadaEm && d <= hoje) datas.push(d);
  }
  return datas;
}

/** Quanto guardar por mês até o prazo (falta ÷ meses restantes, contando o atual); null sem prazo ou já atingido. */
export function guardarPorMes(o: { alvo: number; aportes: number; prazo: DataISO | null }, hoje: DataISO): number | null {
  const falta = o.alvo - o.aportes;
  if (!o.prazo || falta <= 0) return null;
  const meses = indiceMes(o.prazo) - indiceMes(hoje) + 1;
  return meses <= 1 ? falta : Math.ceil(falta / meses);
}
