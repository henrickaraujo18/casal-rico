import "server-only";
import { um, type Ctx } from "@/lib/db";
import { inserirLancamentos } from "./gravar";
import { listarCadastrosCom } from "./cadastros";
import { todosLancamentosCom } from "./consultas";
import { hojeSP, indiceMes } from "@/dominio/datas";
import { parseValor } from "@/dominio/dinheiro";
import { saldoTerceiro } from "@/dominio/terceiros";
import type { DataISO, Lancamento, Terceiro } from "@/dominio/tipos";

export type ResumoTerceiro = {
  terceiro: Terceiro;
  saldo: { emAberto: number; futuro: number; recebido: number };
  compras: Lancamento[];
};

export async function resumoTerceirosCom(c: Ctx, hoje: DataISO = hojeSP()): Promise<ResumoTerceiro[]> {
  const [cad, l] = await Promise.all([listarCadastrosCom(c), todosLancamentosCom(c)]);
  return cad.terceiros.map((terceiro) => ({
    terceiro,
    saldo: saldoTerceiro(terceiro.id, l, hoje),
    compras: l
      .filter((x) => x.terceiroId === terceiro.id && x.tipo === "despesa")
      .sort((a, b) => (a.vencimento ?? a.data).localeCompare(b.vencimento ?? b.data)),
  }));
}

/** O terceiro devolveu dinheiro (no todo ou em parte): entra na conta, sem contar como receita do casal. */
export async function registrarRecebimentoCom(
  c: Ctx,
  p: { terceiroId: string; valorTexto: string; contaId: string; membroId: string },
  hoje: DataISO = hojeSP(),
): Promise<number> {
  const valor = parseValor(p.valorTexto);
  if (valor === null || valor <= 0) throw new Error("Valor inválido");
  if (!p.contaId) throw new Error("Escolha a conta");
  const t = await um<{ nome: string }>(c.db, "select nome from terceiros where id = ? and casa_id = ?", p.terceiroId, c.casaId);
  if (!t) throw new Error("Pessoa não encontrada");
  const ok = await inserirLancamentos(c, [
      {
        tipo: "recebimento_terceiro",
        valor,
        data: hoje,
        mes_competencia: indiceMes(hoje),
        forma: "pix",
        membro_id: p.membroId,
        terceiro_id: p.terceiroId,
        conta_destino_id: p.contaId,
        descricao: `Recebido de ${t.nome}`,
      },
  ]).catch(() => 0);
  if (!ok) throw new Error("Não foi possível registrar");
  return valor;
}
