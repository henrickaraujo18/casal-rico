import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { clienteServidor } from "@/lib/supabase/servidor";
import { listarCadastrosCom } from "./cadastros";
import { hojeSP, indiceMes } from "@/dominio/datas";
import { parseValor } from "@/dominio/dinheiro";
import { faturaDaCompra } from "@/dominio/fatura";
import { lancamentosDevidos } from "@/dominio/recorrencias";
import type { DataISO, FormaPagamento } from "@/dominio/tipos";

export const SUFIXO_CONFIRMAR = " (confirmar valor)";

export type ModeloRecorrencia = {
  tipo: "despesa" | "receita";
  descricao: string;
  valor: number;
  categoriaId: string | null;
  membroId: string;
  contaId: string | null;
  cartaoId: string | null;
  forma: FormaPagamento | null;
};
export type Recorrencia = { id: string; modelo: ModeloRecorrencia; dia: number; ativa: boolean; ultimoMesGerado: number | null; criadaEm: DataISO };

export type EntradaRecorrencia = {
  tipo: "despesa" | "receita";
  descricao: string;
  valorTexto: string;
  categoriaId?: string | null;
  membroId: string;
  contaId?: string | null;
  cartaoId?: string | null;
  forma?: FormaPagamento | null;
  dia: number;
};

type Linha = { id: string; modelo: ModeloRecorrencia; dia: number; ativa: boolean; ultimo_mes_gerado: number | null; criado_em: string };
const paraRecorrencia = (r: Linha): Recorrencia => ({
  id: r.id,
  modelo: r.modelo,
  dia: r.dia,
  ativa: r.ativa,
  ultimoMesGerado: r.ultimo_mes_gerado,
  criadaEm: hojeSP(new Date(r.criado_em)),
});

export async function listarRecorrenciasCom(sb: SupabaseClient): Promise<Recorrencia[]> {
  const { data } = await sb.from("recorrencias").select("id, modelo, dia, ativa, ultimo_mes_gerado, criado_em").order("criado_em");
  return ((data ?? []) as Linha[]).map(paraRecorrencia);
}

export async function salvarRecorrenciaCom(sb: SupabaseClient, casaId: string, e: EntradaRecorrencia, hoje: DataISO = hojeSP()) {
  const valor = parseValor(e.valorTexto);
  if (valor === null || valor <= 0) throw new Error("Valor inválido");
  if (!e.descricao.trim()) throw new Error("Dê um nome, ex.: Salário");
  if (!Number.isInteger(e.dia) || e.dia < 1 || e.dia > 31) throw new Error("Dia deve ser de 1 a 31");
  const credito = e.tipo === "despesa" && e.forma === "credito";
  if (credito && !e.cartaoId) throw new Error("Escolha o cartão");
  const modelo: ModeloRecorrencia = {
    tipo: e.tipo,
    descricao: e.descricao.trim(),
    valor,
    categoriaId: e.categoriaId ?? null,
    membroId: e.membroId,
    contaId: credito ? null : (e.contaId ?? null),
    cartaoId: credito ? (e.cartaoId ?? null) : null,
    forma: e.forma ?? "pix",
  };
  const { data, error } = await sb
    .from("recorrencias")
    .insert({ casa_id: casaId, modelo, dia: e.dia, criado_em: `${hoje}T12:00:00-03:00` })
    .select("id")
    .single();
  if (error) throw new Error("Não foi possível salvar a recorrência");
  return { id: data.id as string };
}

export async function alternarRecorrenciaCom(sb: SupabaseClient, id: string, ativa: boolean) {
  const { error } = await sb.from("recorrencias").update({ ativa }).eq("id", id);
  if (error) throw new Error("Não foi possível mudar a recorrência");
}

export async function excluirRecorrenciaCom(sb: SupabaseClient, id: string) {
  const { error } = await sb.from("recorrencias").delete().eq("id", id);
  if (error) throw new Error("Não foi possível excluir");
}

/** Gera o que está pendente até hoje em cada recorrência ativa. Idempotente. Devolve quantos lançamentos criou. */
export async function gerarRecorrenciasPendentesCom(sb: SupabaseClient, hoje: DataISO = hojeSP()): Promise<number> {
  const recs = (await listarRecorrenciasCom(sb)).filter((r) => r.ativa);
  const pendentes = recs.map((r) => ({ r, datas: lancamentosDevidos(r, hoje) })).filter((x) => x.datas.length);
  if (!pendentes.length) return 0;
  const cad = await listarCadastrosCom(sb);
  let n = 0;
  for (const { r, datas } of pendentes) {
    const m = r.modelo;
    const cartao = m.cartaoId ? cad.cartoes.find((c) => c.id === m.cartaoId) : undefined;
    const itens = datas.map((data) => {
      const fatura = cartao ? faturaDaCompra(cartao, data) : null;
      return {
        tipo: m.tipo,
        valor: m.valor,
        data,
        mes_competencia: indiceMes(data),
        forma: m.forma,
        categoria_id: m.categoriaId,
        membro_id: m.membroId,
        conta_id: m.contaId,
        cartao_id: cartao?.id ?? null,
        ...(fatura ? { fatura_fechamento: fatura.fechamento, fatura_vencimento: fatura.vencimento } : {}),
        descricao: m.tipo === "receita" ? m.descricao + SUFIXO_CONFIRMAR : m.descricao,
        recorrencia_id: r.id,
        origem: "recorrencia",
      };
    });
    const { data, error } = await sb.rpc("gerar_recorrencia", {
      rec: r.id,
      esperado: r.ultimoMesGerado,
      novo: indiceMes(datas[datas.length - 1]),
      itens,
    });
    if (error) throw new Error("Não foi possível gerar as recorrências");
    n += Number(data ?? 0);
  }
  return n;
}

export type PendenteConfirmacao = { id: string; descricao: string; valor: number; data: DataISO };

export async function pendentesConfirmacaoCom(sb: SupabaseClient): Promise<PendenteConfirmacao[]> {
  const { data } = await sb
    .from("lancamentos")
    .select("id, descricao, valor, data")
    .not("recorrencia_id", "is", null)
    .like("descricao", `%${SUFIXO_CONFIRMAR}`)
    .order("data");
  return ((data ?? []) as { id: string; descricao: string; valor: number; data: string }[]).map((x) => ({
    id: x.id,
    descricao: x.descricao.slice(0, -SUFIXO_CONFIRMAR.length),
    valor: Number(x.valor),
    data: x.data,
  }));
}

/** Confirma o valor de uma receita recorrente (pode corrigir o valor) e tira o "(confirmar valor)". */
export async function confirmarValorCom(sb: SupabaseClient, id: string, valorTexto: string) {
  const valor = parseValor(valorTexto);
  if (valor === null || valor <= 0) throw new Error("Valor inválido");
  const { data: x } = await sb.from("lancamentos").select("descricao").eq("id", id).single();
  if (!x) throw new Error("Lançamento não encontrado");
  const descricao = x.descricao.endsWith(SUFIXO_CONFIRMAR) ? x.descricao.slice(0, -SUFIXO_CONFIRMAR.length) : x.descricao;
  const { error } = await sb.from("lancamentos").update({ valor, descricao }).eq("id", id);
  if (error) throw new Error("Não foi possível confirmar");
}

/**
 * Gera recorrências pendentes uma vez por requisição (layout e páginas chamam; o cache do React
 * deduplica). Falha não derruba a página: a próxima abertura tenta de novo.
 */
export const gerarRecorrenciasPendentes = cache(async (): Promise<number> => {
  try {
    return await gerarRecorrenciasPendentesCom(await clienteServidor());
  } catch {
    return 0;
  }
});
