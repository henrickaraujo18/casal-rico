import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { indiceMes } from "@/dominio/datas";
import { parseValor } from "@/dominio/dinheiro";
import type { DataISO, Lancamento } from "@/dominio/tipos";
import { SELECT_LANCAMENTO, linhaParaLancamento, type LinhaLancamento } from "./mapear";

export type FiltroExtrato = { mes: number; membroId?: string; forma?: string; busca?: string };

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Lançamentos do mês de competência, do mais recente para o mais antigo. */
export async function listarLancamentosCom(sb: SupabaseClient, f: FiltroExtrato): Promise<Lancamento[]> {
  let q = sb.from("lancamentos").select(SELECT_LANCAMENTO).eq("mes_competencia", f.mes);
  if (f.membroId) q = q.eq("membro_id", f.membroId);
  if (f.forma) q = q.eq("forma", f.forma);
  const { data, error } = await q.order("data", { ascending: false }).order("criado_em", { ascending: false });
  if (error) throw new Error("Não foi possível carregar o extrato");
  let l = (data ?? []).map((r) => linhaParaLancamento(r as LinhaLancamento));
  const busca = semAcento(f.busca?.trim() ?? "");
  if (busca) l = l.filter((x) => semAcento(`${x.descricao} ${x.categoria ?? ""}`).includes(busca));
  return l;
}

export type MudancasLancamento = {
  categoriaId?: string;
  descricao?: string;
  terceiroId?: string | null;
  membroId?: string;
  valorTexto?: string;
  data?: DataISO;
};

async function alvo(sb: SupabaseClient, id: string) {
  const { data, error } = await sb.from("lancamentos").select("id, grupo_parcelas_id, forma").eq("id", id).single();
  if (error || !data) throw new Error("Lançamento não encontrado");
  return data as { id: string; grupo_parcelas_id: string | null; forma: string | null };
}

/** Edita um lançamento; com escopo 'todas', aplica categoria/descrição/pessoa a todas as parcelas do grupo. */
export async function editarLancamentoCom(
  sb: SupabaseClient,
  id: string,
  m: MudancasLancamento,
  escopo: "esta" | "todas",
): Promise<void> {
  const l = await alvo(sb, id);
  const comum: Record<string, unknown> = {};
  if (m.categoriaId !== undefined) comum.categoria_id = m.categoriaId;
  if (m.descricao !== undefined) comum.descricao = m.descricao.trim().slice(0, 200);
  if (m.terceiroId !== undefined) comum.terceiro_id = m.terceiroId || null;
  if (m.membroId !== undefined) comum.membro_id = m.membroId;

  const soEsta: Record<string, unknown> = {};
  if (m.valorTexto !== undefined) {
    const v = parseValor(m.valorTexto);
    if (v === null) throw new Error("Valor inválido");
    soEsta.valor = v;
  }
  if (m.data !== undefined && l.forma !== "credito") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(m.data)) throw new Error("Data inválida");
    soEsta.data = m.data;
    soEsta.mes_competencia = indiceMes(m.data);
  }

  if (escopo === "todas" && l.grupo_parcelas_id) {
    if (Object.keys(comum).length) {
      const { error } = await sb.from("lancamentos").update(comum).eq("grupo_parcelas_id", l.grupo_parcelas_id);
      if (error) throw new Error("Não foi possível salvar");
    }
    if (Object.keys(soEsta).length) {
      const { error } = await sb.from("lancamentos").update(soEsta).eq("id", id);
      if (error) throw new Error("Não foi possível salvar");
    }
    return;
  }
  const tudo = { ...comum, ...soEsta };
  if (!Object.keys(tudo).length) return;
  const { error } = await sb.from("lancamentos").update(tudo).eq("id", id);
  if (error) throw new Error("Não foi possível salvar");
}

/** Exclui o lançamento; com escopo 'todas', exclui todas as parcelas do grupo. */
export async function excluirLancamentoCom(sb: SupabaseClient, id: string, escopo: "esta" | "todas"): Promise<void> {
  const l = await alvo(sb, id);
  const q =
    escopo === "todas" && l.grupo_parcelas_id
      ? sb.from("lancamentos").delete().eq("grupo_parcelas_id", l.grupo_parcelas_id)
      : sb.from("lancamentos").delete().eq("id", id);
  const { error } = await q;
  if (error) throw new Error("Não foi possível excluir");
}
