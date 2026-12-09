import "server-only";
import type { Ctx } from "@/lib/db";
import { inserirLancamentos, type ItemLancamento } from "./gravar";
import { listarCadastrosCom } from "./cadastros";
import { todosLancamentosCom } from "./consultas";
import { ajusteParaConferir, saldoConta } from "@/dominio/contas";
import { hojeSP, indiceMes } from "@/dominio/datas";
import { parseValor } from "@/dominio/dinheiro";
import type { Conta, DataISO } from "@/dominio/tipos";

export async function saldosDasContasCom(c: Ctx, hoje: DataISO = hojeSP()): Promise<{ conta: Conta; saldo: number }[]> {
  const [cad, l] = await Promise.all([listarCadastrosCom(c), todosLancamentosCom(c)]);
  return cad.contas.map((conta) => ({ conta, saldo: saldoConta(conta.id, conta.saldoInicial, l, hoje) }));
}

async function inserir(c: Ctx, item: ItemLancamento) {
  try {
    await inserirLancamentos(c, [item]);
  } catch {
    throw new Error("Não foi possível salvar");
  }
}

/** Cria um ajuste que leva o saldo calculado ao saldo real informado; nada se já batem. */
export async function conferirSaldoCom(
  c: Ctx,
  p: { contaId: string; saldoRealTexto: string; membroId: string },
  hoje: DataISO = hojeSP(),
): Promise<{ ajuste: number | null }> {
  const real = parseValor(p.saldoRealTexto.trim().replace(/^-/, ""));
  if (real === null) throw new Error("Valor inválido");
  const saldoReal = p.saldoRealTexto.trim().startsWith("-") ? -real : real;
  const atual = (await saldosDasContasCom(c, hoje)).find((s) => s.conta.id === p.contaId);
  if (!atual) throw new Error("Conta não encontrada");
  const ajuste = ajusteParaConferir(atual.saldo, saldoReal);
  if (ajuste === null) return { ajuste: null };
  await inserir(c, {
    tipo: "ajuste",
    valor: ajuste,
    data: hoje,
    mes_competencia: indiceMes(hoje),
    forma: null,
    membro_id: p.membroId,
    conta_id: p.contaId,
    descricao: "Ajuste de saldo",
  });
  return { ajuste };
}

export async function transferirCom(
  c: Ctx,
  p: { origemId: string; destinoId: string; valorTexto: string; membroId: string },
  hoje: DataISO = hojeSP(),
): Promise<void> {
  if (!p.origemId || !p.destinoId || p.origemId === p.destinoId) throw new Error("Escolha contas diferentes");
  const valor = parseValor(p.valorTexto);
  if (valor === null || valor <= 0) throw new Error("Valor inválido");
  await inserir(c, {
    tipo: "transferencia",
    valor,
    data: hoje,
    mes_competencia: indiceMes(hoje),
    forma: null,
    membro_id: p.membroId,
    conta_id: p.origemId,
    conta_destino_id: p.destinoId,
    descricao: "Transferência",
  });
}
