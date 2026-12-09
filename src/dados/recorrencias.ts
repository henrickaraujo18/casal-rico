import "server-only";
import { cache } from "react";
import { executar, novoId, todos, um, type Ctx } from "@/lib/db";
import { inserirLancamentos, type ItemLancamento } from "./gravar";
import { obterContexto } from "./sessao";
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

type Linha = { id: string; modelo: string; dia: number; ativa: number; ultimo_mes_gerado: number | null; criado_em: string };
const paraRecorrencia = (r: Linha): Recorrencia => ({
  id: r.id,
  modelo: JSON.parse(r.modelo) as ModeloRecorrencia,
  dia: r.dia,
  ativa: Boolean(r.ativa),
  ultimoMesGerado: r.ultimo_mes_gerado,
  criadaEm: hojeSP(new Date(r.criado_em)),
});

export async function listarRecorrenciasCom(c: Ctx): Promise<Recorrencia[]> {
  const linhas = await todos<Linha>(c.db, "select id, modelo, dia, ativa, ultimo_mes_gerado, criado_em from recorrencias where casa_id = ? order by criado_em, rowid", c.casaId);
  return linhas.map(paraRecorrencia);
}

export async function salvarRecorrenciaCom(c: Ctx, e: EntradaRecorrencia, hoje: DataISO = hojeSP()) {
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
  const id = novoId();
  try {
    await executar(c.db, "insert into recorrencias (id, casa_id, modelo, dia, criado_em) values (?, ?, ?, ?, ?)",
      id, c.casaId, JSON.stringify(modelo), e.dia, new Date(`${hoje}T12:00:00-03:00`).toISOString());
  } catch {
    throw new Error("Não foi possível salvar a recorrência");
  }
  return { id };
}

export async function alternarRecorrenciaCom(c: Ctx, id: string, ativa: boolean) {
  if (!(await executar(c.db, "update recorrencias set ativa = ? where id = ? and casa_id = ?", ativa, id, c.casaId)))
    throw new Error("Não foi possível mudar a recorrência");
}

export async function excluirRecorrenciaCom(c: Ctx, id: string) {
  if (!(await executar(c.db, "delete from recorrencias where id = ? and casa_id = ?", id, c.casaId)))
    throw new Error("Não foi possível excluir");
}

/**
 * Gera o que está pendente até hoje em cada recorrência ativa. Idempotente: o índice único
 * (recorrencia_id, data) ignora o que outra aba já gerou. Devolve quantos lançamentos criou.
 */
export async function gerarRecorrenciasPendentesCom(c: Ctx, hoje: DataISO = hojeSP()): Promise<number> {
  const recs = (await listarRecorrenciasCom(c)).filter((r) => r.ativa);
  const pendentes = recs.map((r) => ({ r, datas: lancamentosDevidos(r, hoje) })).filter((x) => x.datas.length);
  if (!pendentes.length) return 0;
  const cad = await listarCadastrosCom(c);
  let n = 0;
  for (const { r, datas } of pendentes) {
    const m = r.modelo;
    const cartao = m.cartaoId ? cad.cartoes.find((k) => k.id === m.cartaoId) : undefined;
    const itens = datas.map((data): ItemLancamento => {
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
    n += await inserirLancamentos(c, itens, true);
    await executar(c.db, "update recorrencias set ultimo_mes_gerado = max(coalesce(ultimo_mes_gerado, 0), ?) where id = ? and casa_id = ?",
      indiceMes(datas[datas.length - 1]), r.id, c.casaId);
  }
  return n;
}

export type PendenteConfirmacao = { id: string; descricao: string; valor: number; data: DataISO };

export async function pendentesConfirmacaoCom(c: Ctx): Promise<PendenteConfirmacao[]> {
  const data = await todos<{ id: string; descricao: string; valor: number; data: string }>(
    c.db,
    "select id, descricao, valor, data from lancamentos where casa_id = ? and recorrencia_id is not null and substr(descricao, -length(?)) = ? order by data",
    c.casaId, SUFIXO_CONFIRMAR, SUFIXO_CONFIRMAR);
  return data.map((x) => ({
    id: x.id,
    descricao: x.descricao.slice(0, -SUFIXO_CONFIRMAR.length),
    valor: Number(x.valor),
    data: x.data,
  }));
}

/** Confirma o valor de uma receita recorrente (pode corrigir o valor) e tira o "(confirmar valor)". */
export async function confirmarValorCom(c: Ctx, id: string, valorTexto: string) {
  const valor = parseValor(valorTexto);
  if (valor === null || valor <= 0) throw new Error("Valor inválido");
  const x = await um<{ descricao: string }>(c.db, "select descricao from lancamentos where id = ? and casa_id = ?", id, c.casaId);
  if (!x) throw new Error("Lançamento não encontrado");
  const descricao = x.descricao.endsWith(SUFIXO_CONFIRMAR) ? x.descricao.slice(0, -SUFIXO_CONFIRMAR.length) : x.descricao;
  await executar(c.db, "update lancamentos set valor = ?, descricao = ? where id = ? and casa_id = ?", valor, descricao, id, c.casaId);
}

/**
 * Gera recorrências pendentes uma vez por requisição (layout e páginas chamam; o cache do React
 * deduplica). Falha não derruba a página: a próxima abertura tenta de novo.
 */
export const gerarRecorrenciasPendentes = cache(async (): Promise<number> => {
  try {
    const c = await obterContexto();
    return c ? await gerarRecorrenciasPendentesCom(c) : 0;
  } catch {
    return 0;
  }
});
