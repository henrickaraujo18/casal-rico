import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { listarCadastrosCom } from "./cadastros";
import { todosLancamentosCom } from "./consultas";
import { listarRecorrenciasCom, type Recorrencia } from "./recorrencias";
import { hojeSP, indiceMes } from "@/dominio/datas";
import { parseValor } from "@/dominio/dinheiro";
import { gastosDoMes } from "@/dominio/indicadores";
import { guardarPorMes } from "@/dominio/recorrencias";
import type { DataISO } from "@/dominio/tipos";

const valorOuErro = (t: string, msg = "Valor inválido") => {
  const v = parseValor(t);
  if (v === null || v <= 0) throw new Error(msg);
  return v;
};

/** Valor vazio ou zero remove o limite. */
export async function salvarLimiteCom(sb: SupabaseClient, casaId: string, categoriaId: string, valorTexto: string) {
  const t = valorTexto.trim();
  if (!t || parseValor(t) === 0) {
    const { error } = await sb.from("limites").delete().eq("categoria_id", categoriaId);
    if (error) throw new Error("Não foi possível remover o limite");
    return;
  }
  const valor = valorOuErro(t);
  const { error } = await sb.from("limites").upsert({ casa_id: casaId, categoria_id: categoriaId, valor }, { onConflict: "categoria_id" });
  if (error) throw new Error("Não foi possível salvar o limite");
}

export async function salvarObjetivoCom(sb: SupabaseClient, casaId: string, e: { nome: string; alvoTexto: string; prazo: DataISO | null; contaId?: string | null }) {
  if (!e.nome.trim()) throw new Error("Dê um nome ao objetivo");
  const valor_alvo = valorOuErro(e.alvoTexto, "Valor do objetivo inválido");
  const { data, error } = await sb
    .from("objetivos")
    .insert({ casa_id: casaId, nome: e.nome.trim(), valor_alvo, prazo: e.prazo || null, conta_id: e.contaId ?? null })
    .select("id")
    .single();
  if (error) throw new Error("Não foi possível salvar o objetivo");
  return { id: data.id as string };
}

export async function aportarObjetivoCom(sb: SupabaseClient, id: string, valorTexto: string) {
  const v = valorOuErro(valorTexto);
  const { data: o } = await sb.from("objetivos").select("aportes").eq("id", id).single();
  if (!o) throw new Error("Objetivo não encontrado");
  const { error } = await sb.from("objetivos").update({ aportes: Number(o.aportes) + v }).eq("id", id);
  if (error) throw new Error("Não foi possível guardar");
}

export async function salvarDividaCom(sb: SupabaseClient, casaId: string, e: { nome: string; saldoTexto: string; parcelaTexto: string; dataFinal: DataISO | null }) {
  if (!e.nome.trim()) throw new Error("Dê um nome à dívida");
  const saldo_devedor = valorOuErro(e.saldoTexto, "Saldo devedor inválido");
  const parcela = valorOuErro(e.parcelaTexto, "Parcela inválida");
  const { data, error } = await sb
    .from("dividas")
    .insert({ casa_id: casaId, nome: e.nome.trim(), saldo_devedor, parcela, data_final: e.dataFinal || null })
    .select("id")
    .single();
  if (error) throw new Error("Não foi possível salvar a dívida");
  return { id: data.id as string };
}

export async function pagarParcelaDividaCom(sb: SupabaseClient, p: { dividaId: string; contaId: string; membroId: string }, hoje: DataISO = hojeSP()) {
  const { data, error } = await sb.rpc("pagar_parcela_divida", { divida: p.dividaId, conta: p.contaId, membro: p.membroId, dia: hoje });
  if (error) throw new Error(error.message.includes("Nada a pagar") ? "Essa dívida já está quitada" : "Não foi possível pagar a parcela");
  return Number(data);
}

export type DadosPlanejamento = {
  limites: { categoriaId: string; categoria: string; cor: string; limite: number; gasto: number }[];
  objetivos: { id: string; nome: string; alvo: number; aportes: number; prazo: DataISO | null; guardarPorMes: number | null }[];
  dividas: { id: string; nome: string; saldo: number; parcela: number; dataFinal: DataISO | null }[];
  recorrencias: Recorrencia[];
};

export async function dadosPlanejamentoCom(sb: SupabaseClient, hoje: DataISO = hojeSP()): Promise<DadosPlanejamento> {
  const mes = indiceMes(hoje);
  const [cad, l, lim, obj, div, recorrencias] = await Promise.all([
    listarCadastrosCom(sb),
    todosLancamentosCom(sb, mes),
    sb.from("limites").select("categoria_id, valor"),
    sb.from("objetivos").select("id, nome, valor_alvo, aportes, prazo").order("criado_em"),
    sb.from("dividas").select("id, nome, saldo_devedor, parcela, data_final").order("criado_em"),
    listarRecorrenciasCom(sb),
  ]);
  const gastos = gastosDoMes(l, mes);
  const limites = ((lim.data ?? []) as { categoria_id: string; valor: number }[]).map((x) => {
    const c = cad.categorias.find((k) => k.id === x.categoria_id);
    return {
      categoriaId: x.categoria_id,
      categoria: c?.nome ?? "Categoria",
      cor: c?.cor ?? "#94a3b8",
      limite: Number(x.valor),
      gasto: gastos.filter((g) => c && g.categoria === c.nome).reduce((s, g) => s + g.valor, 0),
    };
  });
  const objetivos = ((obj.data ?? []) as { id: string; nome: string; valor_alvo: number; aportes: number; prazo: string | null }[]).map((o) => ({
    id: o.id,
    nome: o.nome,
    alvo: Number(o.valor_alvo),
    aportes: Number(o.aportes),
    prazo: o.prazo,
    guardarPorMes: guardarPorMes({ alvo: Number(o.valor_alvo), aportes: Number(o.aportes), prazo: o.prazo }, hoje),
  }));
  const dividas = ((div.data ?? []) as { id: string; nome: string; saldo_devedor: number; parcela: number; data_final: string | null }[]).map((d) => ({
    id: d.id,
    nome: d.nome,
    saldo: Number(d.saldo_devedor),
    parcela: Number(d.parcela),
    dataFinal: d.data_final,
  }));
  return { limites, objetivos, dividas, recorrencias };
}
