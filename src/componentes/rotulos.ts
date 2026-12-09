import { diaMesCurto } from "@/dominio/datas";
import type { Cartao, Lancamento, Membro, Terceiro } from "@/dominio/tipos";

export function meioDoLancamento(l: Lancamento, cartoes: Cartao[]): string {
  if (l.tipo === "transferencia") return l.cartaoId ? "Pagamento de fatura" : "Transferência";
  if (l.tipo === "ajuste") return "Ajuste de saldo";
  if (l.forma === "credito") return cartoes.find((c) => c.id === l.cartaoId)?.nome ?? "Crédito";
  return { pix: "Pix", debito: "Débito", dinheiro: "Dinheiro" }[l.forma ?? "pix"] ?? "";
}

export function nomeDoLancamento(l: Lancamento): string {
  const base = l.descricao || l.categoria || (l.tipo === "recebimento_terceiro" ? "Recebimento" : "Sem descrição");
  return l.parcela ? `${base} (${l.parcela.numero}/${l.parcela.total})` : base;
}

export function metaDoLancamento(l: Lancamento, cartoes: Cartao[], membros: Membro[]): string {
  const partes = [diaMesCurto(l.data), l.categoria, meioDoLancamento(l, cartoes), membros.find((m) => m.id === l.membroId)?.nome];
  if (l.vencimento) partes.push(`fatura vence ${diaMesCurto(l.vencimento)}`);
  return partes.filter(Boolean).join(" · ");
}

export const sinal = (l: Lancamento) =>
  l.tipo === "receita" || l.tipo === "recebimento_terceiro" || (l.tipo === "ajuste" && l.valor > 0)
    ? "+"
    : l.tipo === "transferencia"
      ? ""
      : "−";

export const nomeTerceiro = (l: Lancamento, terceiros: Terceiro[]) =>
  terceiros.find((t) => t.id === l.terceiroId)?.nome;
