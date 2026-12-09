import "server-only";
import { todos, type Ctx } from "@/lib/db";
import { SELECT_LANCAMENTO, linhaParaLancamento, type LinhaLancamento } from "./mapear";
import type { Lancamento } from "@/dominio/tipos";

/** Todos os lançamentos da casa (opcionalmente a partir de um mês de competência). */
export async function todosLancamentosCom(c: Ctx, desdeMes?: number): Promise<Lancamento[]> {
  const linhas =
    desdeMes === undefined
      ? await todos<LinhaLancamento>(c.db, `${SELECT_LANCAMENTO} where l.casa_id = ? order by l.data, l.rowid`, c.casaId)
      : await todos<LinhaLancamento>(c.db, `${SELECT_LANCAMENTO} where l.casa_id = ? and l.mes_competencia >= ? order by l.data, l.rowid`, c.casaId, desdeMes);
  return linhas.map(linhaParaLancamento);
}
