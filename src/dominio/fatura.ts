import { dataNoMes, diasNoMes, indiceMes } from "./datas";
import { dividirParcelas } from "./dinheiro";
import type { DataISO, Lancamento } from "./tipos";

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
  return faturaPorFechamento(c, idx + (dia < fechaEsteMes ? 0 : 1) + deslocamento);
}

/** Fatura do cartão que fecha no mês de índice dado. */
export function faturaPorFechamento(c: CartaoRegra, idxFechamento: number): FaturaRef {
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

/** faturaId → total (despesas e ajustes) e pago (transferências de pagamento). */
export function totaisPorFatura(l: Lancamento[]): Map<string, { total: number; pago: number }> {
  const m = new Map<string, { total: number; pago: number }>();
  for (const x of l) {
    if (!x.faturaId) continue;
    const t = m.get(x.faturaId) ?? { total: 0, pago: 0 };
    if (x.tipo === "transferencia") t.pago += x.valor;
    else if (x.tipo === "despesa" || x.tipo === "ajuste") t.total += x.valor;
    m.set(x.faturaId, t);
  }
  return m;
}

/** Soma do que falta pagar nas faturas pagas em parte (seção 8.4.1) que venceram até o mês, pelos totais. */
export function saldoFaturasParciais(
  faturas: { id: string; vencimento: DataISO; status: string }[],
  totais: Map<string, { total: number; pago: number }>,
  mes: number,
): number {
  let s = 0;
  for (const f of faturas) {
    if (indiceMes(f.vencimento) > mes) continue; // status gravado não manda: vale o que foi pago
    const t = totais.get(f.id);
    if (t && t.pago > 0 && t.pago < t.total) s += t.total - t.pago;
  }
  return s;
}
