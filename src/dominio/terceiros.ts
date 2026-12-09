import type { DataISO, Lancamento } from "./tipos";

/** Quanto um terceiro deve: vencido até `ate` menos o recebido, e o que ainda vai vencer. */
export function saldoTerceiro(
  terceiroId: string,
  l: Lancamento[],
  ate: DataISO,
): { emAberto: number; futuro: number; recebido: number } {
  let vencido = 0;
  let futuro = 0;
  let recebido = 0;
  for (const x of l) {
    if (x.terceiroId !== terceiroId) continue;
    if (x.tipo === "despesa") {
      if ((x.vencimento ?? x.data) <= ate) vencido += x.valor;
      else futuro += x.valor;
    } else if (x.tipo === "recebimento_terceiro" && x.data <= ate) {
      recebido += x.valor;
    }
  }
  return { emAberto: vencido - recebido, futuro, recebido };
}
