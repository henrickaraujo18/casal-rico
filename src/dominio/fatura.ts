import { dataNoMes, diasNoMes, indiceMes } from "./datas";
import { dividirParcelas } from "./dinheiro";
import type { DataISO } from "./tipos";

export type CartaoRegra = { id: string; diaFechamento: number; diaVencimento: number };

export type FaturaRef = { fechamento: DataISO; vencimento: DataISO; chave: string };

export type ParcelaGerada = {
  numero: number;
  total: number;
  valor: number;
  mesCompetencia: number;
  fatura: FaturaRef | null;
};

/**
 * Fatura em que cai a compra (spec 8.1): antes do dia de fechamento → fatura que fecha
 * neste mês; no dia ou depois → a do mês seguinte. Vencimento no mesmo mês do fechamento
 * se diaVencimento > diaFechamento, senão no mês seguinte. Dias limitados ao fim do mês.
 */
export function faturaDaCompra(c: CartaoRegra, dataCompra: DataISO, deslocamento = 0): FaturaRef {
  const idx = indiceMes(dataCompra);
  const dia = Number(dataCompra.slice(8, 10));
  const fechaEsteMes = Math.min(c.diaFechamento, diasNoMes(idx));
  const idxFechamento = idx + (dia < fechaEsteMes ? 0 : 1) + deslocamento;
  const anoF = Math.floor(idxFechamento / 12);
  const fechamento = dataNoMes(anoF, idxFechamento - anoF * 12, c.diaFechamento);
  const idxVenc = idxFechamento + (c.diaVencimento > c.diaFechamento ? 0 : 1);
  const anoV = Math.floor(idxVenc / 12);
  const vencimento = dataNoMes(anoV, idxVenc - anoV * 12, c.diaVencimento);
  return { fechamento, vencimento, chave: `${c.id}:${fechamento.slice(0, 7)}` };
}

export function gerarParcelas(args: {
  valorTotal: number;
  parcelas: number;
  dataCompra: DataISO;
  cartao: CartaoRegra | null;
  primeiraParcela?: number;
}): ParcelaGerada[] {
  const { valorTotal, parcelas, dataCompra, cartao } = args;
  const inicio = Math.max(1, args.primeiraParcela ?? 1);
  const valores = dividirParcelas(valorTotal, parcelas);
  const idx = indiceMes(dataCompra);
  const out: ParcelaGerada[] = [];
  for (let k = inicio; k <= parcelas; k++) {
    out.push({
      numero: k,
      total: parcelas,
      valor: valores[k - 1],
      mesCompetencia: idx + (k - 1),
      fatura: cartao ? faturaDaCompra(cartao, dataCompra, k - 1) : null,
    });
  }
  return out;
}
