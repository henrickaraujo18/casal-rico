import type { FormaPagamento, Lancamento, TipoLancamento } from "@/dominio/tipos";

/** Consulta base de lançamentos com o nome da categoria e o vencimento da fatura. Complete com o WHERE (l.casa_id = ? …). */
export const SELECT_LANCAMENTO =
  "select l.*, cat.nome as categoria_nome, f.vencimento as fatura_vencimento from lancamentos l left join categorias cat on cat.id = l.categoria_id left join faturas f on f.id = l.fatura_id";

export type LinhaLancamento = {
  id: string;
  tipo: string;
  valor: number | string;
  data: string;
  mes_competencia: number;
  forma: string | null;
  categoria_id?: string | null;
  categoria_nome?: string | null;
  membro_id: string;
  terceiro_id: string | null;
  conta_id: string | null;
  conta_destino_id: string | null;
  cartao_id: string | null;
  fatura_id: string | null;
  fatura_vencimento?: string | null;
  grupo_parcelas_id: string | null;
  parcela_numero: number | null;
  parcelas_total: number | null;
  descricao: string | null;
  recorrencia_id: string | null;
  divida_id: string | null;
  [outra: string]: unknown;
};

/** Único ponto de conversão de uma linha de `lancamentos` para o tipo do domínio. */
export function linhaParaLancamento(row: LinhaLancamento): Lancamento {
  const temParcela = row.grupo_parcelas_id && row.parcela_numero && row.parcelas_total;
  return {
    id: row.id,
    tipo: row.tipo as TipoLancamento,
    valor: Number(row.valor),
    data: row.data,
    mesCompetencia: row.mes_competencia,
    forma: (row.forma as FormaPagamento | null) ?? null,
    categoria: row.categoria_nome ?? null,
    membroId: row.membro_id,
    terceiroId: row.terceiro_id,
    contaId: row.conta_id,
    contaDestinoId: row.conta_destino_id,
    cartaoId: row.cartao_id,
    faturaId: row.fatura_id,
    vencimento: row.fatura_vencimento ?? null,
    parcela: temParcela
      ? { numero: row.parcela_numero!, total: row.parcelas_total!, grupoId: row.grupo_parcelas_id! }
      : null,
    descricao: row.descricao ?? "",
    dividaId: row.divida_id,
    recorrenciaId: row.recorrencia_id,
  };
}
