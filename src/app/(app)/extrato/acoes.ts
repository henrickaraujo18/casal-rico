"use server";

import { exigirContexto, obterSessao } from "@/dados/sessao";
import { revalidatePath } from "next/cache";
import type { Ctx } from "@/lib/db";
import { redirect } from "next/navigation";
import { editarLancamentoCom, excluirLancamentoCom, type MudancasLancamento } from "@/dados/extrato";

type Resultado = { ok: true } | { ok: false; erro: string };

async function rodar(fn: (sb: Ctx) => Promise<void>): Promise<Resultado> {
  if (!(await obterSessao())) redirect("/entrar");
  try {
    await fn(await exigirContexto());
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Algo deu errado" };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function editarLancamento(id: string, mudancas: MudancasLancamento, escopo: "esta" | "todas") {
  return rodar((sb) => editarLancamentoCom(sb, id, mudancas, escopo));
}

export async function excluirLancamento(id: string, escopo: "esta" | "todas") {
  return rodar((sb) => excluirLancamentoCom(sb, id, escopo));
}
