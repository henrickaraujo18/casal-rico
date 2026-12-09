"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { moverParaFaturaCom, pagarFaturaCom } from "@/dados/faturas";
import { obterSessao } from "@/dados/sessao";
import { formatBRL, parseValor } from "@/dominio/dinheiro";
import { clienteServidor } from "@/lib/supabase/servidor";

export type Resultado = { ok: true; mensagem: string; restante?: number } | { ok: false; erro: string };

export async function pagarFatura(faturaId: string, valorTexto: string, contaId: string): Promise<Resultado> {
  const sessao = await obterSessao();
  if (!sessao) redirect("/entrar");
  const valor = parseValor(valorTexto);
  if (valor === null || valor <= 0) return { ok: false, erro: "Valor inválido" };
  if (!contaId) return { ok: false, erro: "Escolha a conta" };
  try {
    const r = await pagarFaturaCom(await clienteServidor(), { faturaId, valor, contaId, membroId: sessao.membro.id });
    revalidatePath("/", "layout");
    return {
      ok: true,
      restante: r.restante,
      mensagem: r.status === "paga" ? "Fatura paga." : `Pagamento registrado. Faltam ${formatBRL(r.restante)}.`,
    };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Algo deu errado" };
  }
}

export async function moverParaFatura(lancamentoId: string, deslocamento: -1 | 1): Promise<Resultado> {
  if (!(await obterSessao())) redirect("/entrar");
  try {
    await moverParaFaturaCom(await clienteServidor(), lancamentoId, deslocamento);
    revalidatePath("/", "layout");
    return { ok: true, mensagem: deslocamento > 0 ? "Movida para a próxima fatura." : "Movida para a fatura anterior." };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Algo deu errado" };
  }
}
