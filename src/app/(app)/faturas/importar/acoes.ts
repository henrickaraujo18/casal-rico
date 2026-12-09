"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { confirmarImportacaoCom, type LinhaConfirmada } from "@/dados/importacao";
import { obterSessao } from "@/dados/sessao";
import type { FaturaLida } from "@/dominio/importacao-arquivos";
import { clienteServidor } from "@/lib/supabase/servidor";

export async function confirmarImportacao(
  cartaoId: string,
  fatura: Pick<FaturaLida, "fechamento" | "vencimento">,
  linhas: LinhaConfirmada[],
): Promise<{ ok: true; n: number } | { ok: false; erro: string }> {
  if (!(await obterSessao())) redirect("/entrar");
  try {
    const n = await confirmarImportacaoCom(await clienteServidor(), { cartaoId, fatura, linhas });
    revalidatePath("/", "layout");
    return { ok: true, n };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Algo deu errado" };
  }
}
