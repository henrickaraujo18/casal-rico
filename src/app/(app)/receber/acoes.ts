"use server";

import { exigirContexto, obterSessao } from "@/dados/sessao";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { registrarRecebimentoCom } from "@/dados/receber";
import { formatBRL } from "@/dominio/dinheiro";

export type Resultado = { ok: true; mensagem: string } | { ok: false; erro: string };

export async function registrarRecebimento(terceiroId: string, valorTexto: string, contaId: string): Promise<Resultado> {
  const s = await obterSessao();
  if (!s) redirect("/entrar");
  try {
    const v = await registrarRecebimentoCom(await exigirContexto(), { terceiroId, valorTexto, contaId, membroId: s.membro.id });
    revalidatePath("/", "layout");
    return { ok: true, mensagem: `Recebido ${formatBRL(v)}.` };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Algo deu errado" };
  }
}
