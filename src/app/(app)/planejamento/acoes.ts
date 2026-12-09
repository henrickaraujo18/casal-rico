"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  aportarObjetivoCom,
  pagarParcelaDividaCom,
  salvarDividaCom,
  salvarLimiteCom,
  salvarObjetivoCom,
} from "@/dados/planejamento";
import { alternarRecorrenciaCom, confirmarValorCom, excluirRecorrenciaCom, salvarRecorrenciaCom } from "@/dados/recorrencias";
import { obterSessao } from "@/dados/sessao";
import { formatBRL } from "@/dominio/dinheiro";
import type { FormaPagamento } from "@/dominio/tipos";
import { clienteServidor } from "@/lib/supabase/servidor";

type Estado = { erro?: string; ok?: string };

async function contexto() {
  const s = await obterSessao();
  if (!s) redirect("/entrar");
  return { sb: await clienteServidor(), casaId: s.casaId, membroId: s.membro.id };
}

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opcional = (f: FormData, k: string) => texto(f, k) || null;

async function executar(fn: () => Promise<string | void>, ok: string): Promise<Estado> {
  let msg: string | void;
  try {
    msg = await fn();
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Algo deu errado" };
  }
  revalidatePath("/", "layout");
  return { ok: msg || ok };
}

export async function salvarLimite(_: Estado, f: FormData): Promise<Estado> {
  const { sb, casaId } = await contexto();
  const categoriaId = texto(f, "categoriaId");
  if (!categoriaId) return { erro: "Escolha a categoria" };
  return executar(() => salvarLimiteCom(sb, casaId, categoriaId, texto(f, "valor")), texto(f, "valor") ? "Limite salvo" : "Limite removido");
}

export async function salvarObjetivo(_: Estado, f: FormData): Promise<Estado> {
  const { sb, casaId } = await contexto();
  return executar(() => salvarObjetivoCom(sb, casaId, { nome: texto(f, "nome"), alvoTexto: texto(f, "alvo"), prazo: opcional(f, "prazo") }).then(() => {}), "Objetivo criado");
}

export async function aportarObjetivo(_: Estado, f: FormData): Promise<Estado> {
  const { sb } = await contexto();
  return executar(() => aportarObjetivoCom(sb, texto(f, "id"), texto(f, "valor")), "Guardado");
}

export async function salvarDivida(_: Estado, f: FormData): Promise<Estado> {
  const { sb, casaId } = await contexto();
  return executar(
    () =>
      salvarDividaCom(sb, casaId, {
        nome: texto(f, "nome"),
        saldoTexto: texto(f, "saldo"),
        parcelaTexto: texto(f, "parcela"),
        dataFinal: opcional(f, "dataFinal"),
      }).then(() => {}),
    "Dívida cadastrada",
  );
}

export async function pagarParcelaDivida(_: Estado, f: FormData): Promise<Estado> {
  const { sb, membroId } = await contexto();
  const contaId = texto(f, "contaId");
  if (!contaId) return { erro: "Escolha a conta" };
  return executar(async () => `Parcela de ${formatBRL(await pagarParcelaDividaCom(sb, { dividaId: texto(f, "id"), contaId, membroId }))} paga.`, "Parcela paga");
}

export async function salvarRecorrencia(_: Estado, f: FormData): Promise<Estado> {
  const { sb, casaId } = await contexto();
  const forma = texto(f, "forma") as FormaPagamento;
  return executar(
    () =>
      salvarRecorrenciaCom(sb, casaId, {
        tipo: texto(f, "tipo") === "receita" ? "receita" : "despesa",
        descricao: texto(f, "descricao"),
        valorTexto: texto(f, "valor"),
        categoriaId: opcional(f, "categoriaId"),
        membroId: texto(f, "membroId"),
        contaId: forma === "credito" ? null : opcional(f, "contaId"),
        cartaoId: forma === "credito" ? opcional(f, "cartaoId") : null,
        forma,
        dia: Number(texto(f, "dia")),
      }).then(() => {}),
    "Recorrência criada. Os lançamentos aparecem sozinhos no dia.",
  );
}

export async function alternarRecorrencia(id: string, ativa: boolean) {
  const { sb } = await contexto();
  await alternarRecorrenciaCom(sb, id, ativa);
  revalidatePath("/", "layout");
}

export async function excluirRecorrencia(id: string) {
  const { sb } = await contexto();
  await excluirRecorrenciaCom(sb, id);
  revalidatePath("/", "layout");
}

export async function confirmarValor(id: string, valorTexto: string): Promise<{ ok: true } | { ok: false; erro: string }> {
  const { sb } = await contexto();
  try {
    await confirmarValorCom(sb, id, valorTexto);
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Algo deu errado" };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
