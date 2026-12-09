import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SELECT_LANCAMENTO, linhaParaLancamento, type LinhaLancamento } from "./mapear";
import type { Lancamento } from "@/dominio/tipos";

const PAGINA = 1000;

/** Todos os lançamentos da casa (paginando o limite de 1000 linhas do PostgREST). */
export async function todosLancamentosCom(sb: SupabaseClient, desdeMes?: number): Promise<Lancamento[]> {
  const out: Lancamento[] = [];
  for (let de = 0; ; de += PAGINA) {
    let q = sb.from("lancamentos").select(SELECT_LANCAMENTO);
    if (desdeMes !== undefined) q = q.gte("mes_competencia", desdeMes);
    const { data, error } = await q.order("id").range(de, de + PAGINA - 1);
    if (error) throw new Error("Não foi possível carregar os lançamentos");
    out.push(...(data ?? []).map((r) => linhaParaLancamento(r as LinhaLancamento)));
    if (!data || data.length < PAGINA) return out;
  }
}
