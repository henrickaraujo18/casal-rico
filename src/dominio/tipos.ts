/** Data sem hora no formato YYYY-MM-DD. */
export type DataISO = string;

export type FormaPagamento = "dinheiro" | "pix" | "debito" | "credito";

export type TipoLancamento = "despesa" | "receita" | "transferencia" | "ajuste" | "recebimento_terceiro";

export type Lancamento = {
  id: string;
  tipo: TipoLancamento;
  valor: number;
  data: DataISO;
  mesCompetencia: number;
  forma: FormaPagamento | null;
  categoria: string | null;
  membroId: string;
  terceiroId: string | null;
  contaId: string | null;
  contaDestinoId: string | null;
  cartaoId: string | null;
  faturaId: string | null;
  vencimento: DataISO | null;
  parcela: { numero: number; total: number; grupoId: string } | null;
  descricao: string;
  dividaId: string | null;
  recorrenciaId: string | null;
};
