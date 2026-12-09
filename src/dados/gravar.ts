import "server-only";
import { novoId, sql, type Ctx } from "@/lib/db";

/** Um lançamento a gravar (colunas da tabela). fatura_fechamento/vencimento: a fatura é criada se preciso. */
export type ItemLancamento = {
  tipo: string;
  valor: number;
  data: string;
  mes_competencia: number;
  forma?: string | null;
  categoria_id?: string | null;
  membro_id: string;
  terceiro_id?: string | null;
  conta_id?: string | null;
  conta_destino_id?: string | null;
  cartao_id?: string | null;
  fatura_id?: string | null;
  fatura_fechamento?: string;
  fatura_vencimento?: string;
  grupo_parcelas_id?: string | null;
  parcela_numero?: number | null;
  parcelas_total?: number | null;
  descricao?: string;
  recorrencia_id?: string | null;
  divida_id?: string | null;
  origem?: string;
  lote_importacao_id?: string | null;
};

const COLUNAS = [
  "tipo", "valor", "data", "mes_competencia", "forma", "categoria_id", "membro_id", "terceiro_id", "conta_id",
  "conta_destino_id", "cartao_id", "grupo_parcelas_id", "parcela_numero", "parcelas_total", "descricao",
  "recorrencia_id", "divida_id", "origem", "lote_importacao_id",
] as const;

/** Statement que cria a fatura do cartão que fecha na data (se ainda não existe). */
export const criarFaturaSeFalta = (c: Ctx, cartaoId: string, fechamento: string, vencimento: string) =>
  sql(c.db, "insert into faturas (id, casa_id, cartao_id, fechamento, vencimento) values (?, ?, ?, ?, ?) on conflict (cartao_id, fechamento) do nothing",
    novoId(), c.casaId, cartaoId, fechamento, vencimento);

/**
 * Statements de um lançamento. `ignorarRepetido`: para recorrências, um lançamento já gerado na mesma
 * data é ignorado (índice único recorrencia_id + data).
 */
export function statementsDoLancamento(c: Ctx, it: ItemLancamento, ignorarRepetido = false): D1PreparedStatement[] {
  const out: D1PreparedStatement[] = [];
  const valores = COLUNAS.map((k) => (k === "descricao" ? (it.descricao ?? "") : k === "origem" ? (it.origem ?? "manual") : (it[k] ?? null)));
  let faturaSql = "?";
  const faturaParams: (string | null)[] = [it.fatura_id ?? null];
  if (!it.fatura_id && it.fatura_fechamento && it.cartao_id) {
    out.push(criarFaturaSeFalta(c, it.cartao_id, it.fatura_fechamento, it.fatura_vencimento ?? it.fatura_fechamento));
    faturaSql = "(select id from faturas where casa_id = ? and cartao_id = ? and fechamento = ?)";
    faturaParams.splice(0, 1, c.casaId, it.cartao_id, it.fatura_fechamento);
  }
  out.push(
    sql(
      c.db,
      `insert ${ignorarRepetido ? "or ignore " : ""}into lancamentos (id, casa_id, fatura_id, ${COLUNAS.join(", ")}) values (?, ?, ${faturaSql}, ${COLUNAS.map(() => "?").join(", ")})`,
      novoId(), c.casaId, ...faturaParams, ...(valores as (string | number | null)[]),
    ),
  );
  return out;
}

/** Grava vários lançamentos (ex.: todas as parcelas) numa transação; devolve quantos entraram. */
export async function inserirLancamentos(c: Ctx, itens: ItemLancamento[], ignorarRepetido = false): Promise<number> {
  if (!itens.length) return 0;
  const sts = itens.flatMap((it) => statementsDoLancamento(c, it, ignorarRepetido));
  const r = await c.db.batch(sts);
  // conta só os inserts em lancamentos (o último statement de cada item)
  let n = 0;
  let k = 0;
  for (const it of itens) {
    k += !it.fatura_id && it.fatura_fechamento && it.cartao_id ? 2 : 1;
    n += r[k - 1].meta.changes ?? 0;
  }
  return n;
}
