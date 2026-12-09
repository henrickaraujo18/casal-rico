"use server";

import { exigirContexto, obterSessao } from "@/dados/sessao";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { listarCadastrosCom } from "@/dados/cadastros";
import { criarLancamentoCom, type EntradaLancamento, type ResultadoLancamento } from "@/dados/lancamentos";

export async function criarLancamento(entrada: EntradaLancamento): Promise<ResultadoLancamento> {
  const s = await obterSessao();
  if (!s) redirect("/entrar");
  const sb = await exigirContexto();
  const r = await criarLancamentoCom(sb, { membroId: s.membro.id }, entrada, await listarCadastrosCom(sb));
  if (r.ok) revalidatePath("/", "layout");
  return r;
}
