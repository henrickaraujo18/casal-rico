"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { listarCadastrosCom } from "@/dados/cadastros";
import { criarLancamentoCom, type EntradaLancamento, type ResultadoLancamento } from "@/dados/lancamentos";
import { obterSessao } from "@/dados/sessao";
import { clienteServidor } from "@/lib/supabase/servidor";

export async function criarLancamento(entrada: EntradaLancamento): Promise<ResultadoLancamento> {
  const s = await obterSessao();
  if (!s) redirect("/entrar");
  const sb = await clienteServidor();
  const r = await criarLancamentoCom(sb, { casaId: s.casaId, membroId: s.membro.id }, entrada, await listarCadastrosCom(sb));
  if (r.ok) revalidatePath("/", "layout");
  return r;
}
