import type { Conta, DataISO, FormaPagamento, Lancamento } from "./tipos";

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

/** Pix e débito: conta principal do membro (ou a principal conjunta); dinheiro: Carteira do membro. */
export function contaPadrao(forma: FormaPagamento, membroId: string, contas: Conta[]): string {
  if (forma === "dinheiro") {
    const din = contas.filter((c) => c.tipo === "dinheiro");
    return (din.find((c) => c.donoMembroId === membroId) ?? din.find((c) => !c.donoMembroId) ?? din[0] ?? contas[0])?.id ?? "";
  }
  const banco = contas.filter((c) => c.tipo !== "dinheiro");
  return (
    banco.find((c) => c.principal && c.donoMembroId === membroId) ??
    banco.find((c) => c.principal && !c.donoMembroId) ??
    banco.find((c) => c.donoMembroId === membroId) ??
    banco.find((c) => !c.donoMembroId) ??
    banco[0] ??
    contas[0]
  )?.id ?? "";
}

