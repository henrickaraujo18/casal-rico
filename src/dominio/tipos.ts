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

export type Membro = { id: string; nome: string };
export type Conta = {
  id: string;
  nome: string;
  tipo: "dinheiro" | "corrente" | "poupanca";
  donoMembroId: string | null;
  saldoInicial: number;
  principal: boolean;
};
export type Cartao = {
  id: string;
  diaFechamento: number;
  diaVencimento: number;
  nome: string;
  cor: string;
  limite: number;
  donoMembroId: string | null;
  contaPagadoraId: string | null;
};
export type Categoria = { id: string; nome: string; tipo: "despesa" | "receita"; cor: string };
export type Terceiro = { id: string; nome: string };
