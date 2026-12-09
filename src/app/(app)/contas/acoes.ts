"use server";

import { exigirContexto, obterSessao } from "@/dados/sessao";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { conferirSaldoCom, transferirCom } from "@/dados/contas";
import { formatBRL } from "@/dominio/dinheiro";

export type Resultado = { ok: true; mensagem: string } | { ok: false; erro: string };

async function sessaoOuEntrar() {
  const s = await obterSessao();
  if (!s) redirect("/entrar");
  return s;
}

export async function conferirSaldo(contaId: string, saldoRealTexto: string): Promise<Resultado> {
  const s = await sessaoOuEntrar();
  try {
    const { ajuste } = await conferirSaldoCom(await exigirContexto(), { contaId, saldoRealTexto, membroId: s.membro.id });
    revalidatePath("/", "layout");
    if (ajuste === null) return { ok: true, mensagem: "Saldo já estava certo." };
    return { ok: true, mensagem: `Saldo conferido. Ajuste de ${ajuste > 0 ? "+" : "−"}${formatBRL(Math.abs(ajuste))}.` };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Algo deu errado" };
  }
}

export async function transferir(origemId: string, destinoId: string, valorTexto: string): Promise<Resultado> {
  const s = await sessaoOuEntrar();
  try {
    await transferirCom(await exigirContexto(), { origemId, destinoId, valorTexto, membroId: s.membro.id });
    revalidatePath("/", "layout");
    return { ok: true, mensagem: "Transferência feita." };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Algo deu errado" };
  }
}
