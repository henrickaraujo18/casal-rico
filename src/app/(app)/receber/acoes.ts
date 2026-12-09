"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { registrarRecebimentoCom } from "@/dados/receber";
import { obterSessao } from "@/dados/sessao";
import { formatBRL } from "@/dominio/dinheiro";
import { clienteServidor } from "@/lib/supabase/servidor";

export type Resultado = { ok: true; mensagem: string } | { ok: false; erro: string };

export async function registrarRecebimento(terceiroId: string, valorTexto: string, contaId: string): Promise<Resultado> {
  const s = await obterSessao();
  if (!s) redirect("/entrar");
  try {
    const v = await registrarRecebimentoCom(await clienteServidor(), { terceiroId, valorTexto, contaId, membroId: s.membro.id });
    revalidatePath("/", "layout");
    return { ok: true, mensagem: `Recebido ${formatBRL(v)}.` };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Algo deu errado" };
  }
}
