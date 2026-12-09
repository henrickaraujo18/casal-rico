import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { listarCadastrosCom } from "./cadastros";
import { todosLancamentosCom } from "./consultas";
import { ajusteParaConferir, saldoConta } from "@/dominio/contas";
import { hojeSP, indiceMes } from "@/dominio/datas";
import { parseValor } from "@/dominio/dinheiro";
import type { Conta, DataISO } from "@/dominio/tipos";

export async function saldosDasContasCom(sb: SupabaseClient, hoje: DataISO = hojeSP()): Promise<{ conta: Conta; saldo: number }[]> {
  const [cad, l] = await Promise.all([listarCadastrosCom(sb), todosLancamentosCom(sb)]);
  return cad.contas.map((conta) => ({ conta, saldo: saldoConta(conta.id, conta.saldoInicial, l, hoje) }));
}

async function inserir(sb: SupabaseClient, item: Record<string, unknown>) {
  const { error } = await sb.rpc("inserir_lancamentos", { itens: [item] });
  if (error) throw new Error("Não foi possível salvar");
}

/** Cria um ajuste que leva o saldo calculado ao saldo real informado; nada se já batem. */
export async function conferirSaldoCom(
  sb: SupabaseClient,
  p: { contaId: string; saldoRealTexto: string; membroId: string },
  hoje: DataISO = hojeSP(),
): Promise<{ ajuste: number | null }> {
  const real = parseValor(p.saldoRealTexto.trim().replace(/^-/, ""));
  if (real === null) throw new Error("Valor inválido");
  const saldoReal = p.saldoRealTexto.trim().startsWith("-") ? -real : real;
  const atual = (await saldosDasContasCom(sb, hoje)).find((s) => s.conta.id === p.contaId);
  if (!atual) throw new Error("Conta não encontrada");
  const ajuste = ajusteParaConferir(atual.saldo, saldoReal);
  if (ajuste === null) return { ajuste: null };
  await inserir(sb, {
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
  sb: SupabaseClient,
  p: { origemId: string; destinoId: string; valorTexto: string; membroId: string },
  hoje: DataISO = hojeSP(),
): Promise<void> {
  if (!p.origemId || !p.destinoId || p.origemId === p.destinoId) throw new Error("Escolha contas diferentes");
  const valor = parseValor(p.valorTexto);
  if (valor === null || valor <= 0) throw new Error("Valor inválido");
  await inserir(sb, {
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
