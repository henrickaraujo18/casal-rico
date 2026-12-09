import type { DataISO, Lancamento } from "./tipos";

/**
 * Saldo da conta na data `ate`. Entradas: receita e recebimento de terceiro (na conta de
 * destino, ou na conta do lançamento se não houver destino) e transferência recebida.
 * Saídas: despesa que não é no crédito e transferência enviada (inclui pagar fatura).
 * Ajuste entra com o próprio sinal.
 */
export function saldoConta(contaId: string, saldoInicial: number, l: Lancamento[], ate: DataISO): number {
  let saldo = saldoInicial;
  for (const x of l) {
    if (x.data > ate) continue;
    switch (x.tipo) {
      case "receita":
      case "recebimento_terceiro":
        if ((x.contaDestinoId ?? x.contaId) === contaId) saldo += x.valor;
        break;
      case "despesa":
        if (x.contaId === contaId && x.forma !== "credito") saldo -= x.valor;
        break;
      case "transferencia":
        if (x.contaId === contaId) saldo -= x.valor;
        if (x.contaDestinoId === contaId) saldo += x.valor;
        break;
      case "ajuste":
        if (x.contaId === contaId) saldo += x.valor;
        break;
    }
  }
  return saldo;
}

/** Valor do ajuste que leva o saldo calculado ao real; null se já batem. */
export function ajusteParaConferir(saldoCalculado: number, saldoReal: number): number | null {
  const d = saldoReal - saldoCalculado;
  return d === 0 ? null : d;
}
